import { iosEvent } from "@/lib/ios";
import { supportsMobileWebPush } from "@/lib/androidPush";
import { useEffect, useRef } from "react";
import { trpc } from "@/providers/trpc";
import { realtime } from "@/lib/ws";
import { getCurrentView } from "@/lib/currentView";
import { useAppStore, channelKey, dmKey } from "@/store/useAppStore";
import { voiceManager } from "@/lib/rtc";
import { soundManager } from "@/lib/sound";
import { toast } from "sonner";
import { queryClient } from "@/providers/trpc";
import type { WSServerEvent } from "@contracts/types";
import { showNotificationPopup, toOfficialNotification } from "@/lib/notificationDisplay";

/** Connects the realtime socket and routes events to stores/queries. */
export function useRealtime(myUserId: number | undefined) {
  const utils = trpc.useUtils();
  // Último status de conta conhecido — usado para detectar transições.
  const lastAccountStatus = useRef<string | null>(null);
  const discoveryInvalidateTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!myUserId) return;
    realtime.connect();

    const offConnect = realtime.onConnect(connected => {
      useAppStore.getState().setWsConnected(connected);
      voiceManager.handleRealtimeConnection(connected);
      if (connected) {
        // Recover anything missed while disconnected
        utils.message.unread.invalidate();
        utils.server.list.invalidate();
        utils.server.get.invalidate();
        utils.dm.list.invalidate();
        utils.friend.list.invalidate();
        utils.notification.unreadCount.invalidate();
        utils.notification.list.invalidate();
        utils.official.unreadCount.invalidate();
        utils.official.list.invalidate();
        // Recover messages sent while the socket was down in the open chat.
        const view = getCurrentView();
        if (view.channelId || view.conversationId) {
          const key = view.channelId ? channelKey(view.channelId) : dmKey(view.conversationId!);
          utils.client.message.list
            .query({ channelId: view.channelId, conversationId: view.conversationId, limit: 50 })
            .then(res => useAppStore.getState().mergeRecentMessages(key, res.messages))
            .catch(() => {});
        }
      }
    });

    const off = realtime.on((event: WSServerEvent) => {
      const store = useAppStore.getState();
      const view = getCurrentView();

      switch (event.t) {
        case "message:new": {
          const msg = event.message;
          store.addMessage(msg);
          const isMine = msg.authorId === myUserId;
          if (msg.channelId) {
            if (!isMine) {
              if (view.channelId !== msg.channelId) {
                store.bumpUnreadChannel(msg.channelId);
              }
              void utils.message.unread.invalidate();
            }
          } else if (msg.conversationId) {
            utils.dm.list.invalidate();
            const isActivelyReading =
              view.conversationId === msg.conversationId &&
              document.visibilityState === "visible" &&
              document.hasFocus();
            if (isActivelyReading) {
              void utils.client.message.markRead
                .mutate({
                  conversationId: msg.conversationId,
                  lastMessageId: msg.id,
                })
                .then(() => store.clearUnreadConversation(msg.conversationId!))
                .catch(() => utils.message.unread.invalidate());
            } else if (!isMine) {
              store.bumpUnreadConversation(msg.conversationId);
              const conversation = utils.dm.list
                .getData()
                ?.find(item => item.id === msg.conversationId);
              const muted =
                conversation?.mutedForever === true ||
                (!!conversation?.mutedUntil &&
                  new Date(conversation.mutedUntil).getTime() > Date.now());
              if (!muted) soundManager.play("dm-message");
            }
          }
          break;
        }
        case "message:update":
          // Upsert: se o cliente perdeu o message:new (reconexão etc.),
          // a versão atualizada entra na lista em vez de ser descartada.
          store.upsertMessage(event.message);
          break;
        case "message:delete":
          store.removeMessage(
            event.channelId
              ? channelKey(event.channelId)
              : dmKey(event.conversationId!),
            event.id
          );
          break;
        case "reaction":
          store.setReactions(
            event.channelId
              ? channelKey(event.channelId)
              : dmKey(event.conversationId!),
            event.messageId,
            event.reactions
          );
          break;
        case "typing": {
          const key = event.channelId
            ? channelKey(event.channelId)
            : dmKey(event.conversationId!);
          store.setTyping(
            key,
            event.user.id,
            event.user.name ?? event.user.username ?? "Alguém"
          );
          break;
        }
        case "presence":
          store.setPresence(event.userId, event.status);
          break;
        case "activity:update":
          store.setRobloxActivity(event.userId, event.activity);
          break;
        case "rich-presence:update":
          store.setRichPresence(event.userId, event.activities);
          break;
        case "voice:participants": {
          const roomKey = event.channelId
            ? `c:${event.channelId}`
            : `dm:${event.conversationId}`;
          store.setVoiceParticipants(roomKey, event.participants);
          if (event.serverId) {
            store.setServerVoiceSummary(
              event.serverId,
              event.activeVoiceCount ?? event.participants.length,
              event.voicePreviewMembers ?? event.participants
            );
          }
          voiceManager.syncParticipants(roomKey, event.participants);
          break;
        }
        case "voice:ready": {
          const roomKey = event.channelId
            ? `c:${event.channelId}`
            : `dm:${event.conversationId}`;
          voiceManager.handleVoiceReady(roomKey, event.voiceSessionId);
          break;
        }
        case "voice:denied": {
          voiceManager.handleVoiceDenied(event.reason);
          break;
        }
        case "call:state": {
          if (event.state === "ended") void iosEvent("ended:" + event.callId);
          const affectsCurrentCall = voiceManager.handleCallState(event);
          const isIncomingCall =
            store.incomingCall?.conversationId === event.conversationId;
          if (event.state === "connected" || event.state === "ended") {
            if (isIncomingCall) store.setIncomingCall(null);
            soundManager.stopRingtone();
          }
          if (event.state === "connected" && affectsCurrentCall) {
            soundManager.play("call-connected");
          }
          if (
            event.state === "ended" &&
            (affectsCurrentCall || isIncomingCall)
          ) {
            soundManager.play("call-ended");
            if (event.reason === "unanswered") {
              toast.info(
                "A chamada foi encerrada porque ninguém entrou em 2 minutos."
              );
            } else if (event.reason === "declined") {
              toast.info("A chamada foi recusada.");
            }
          }
          break;
        }
        case "signal": {
          const roomKey = event.channelId
            ? `c:${event.channelId}`
            : `dm:${event.conversationId}`;
          voiceManager.handleSignal(roomKey, event.from, event.data as never);
          break;
        }
        case "companion:session": {
          voiceManager.handleCompanionSession(event.sessionId, event.code);
          break;
        }
        case "companion:paired": {
          voiceManager.handleCompanionPaired(event.sessionId);
          break;
        }
        case "companion:request": {
          voiceManager.handleCompanionRequest(event.sessionId);
          toast.info("Um celular está tentando se conectar como câmera.", {
            description: "Abra o menu da câmera para permitir ou recusar.",
            duration: 10000,
          });
          break;
        }
        case "companion:signal": {
          voiceManager.handleCompanionSignal(
            event.sessionId,
            event.data as never
          );
          break;
        }
        case "companion:control": {
          voiceManager.handleCompanionControl(event.sessionId, event.action);
          break;
        }
        case "companion:state": {
          useAppStore.getState().setVoiceSession({
            companionCameraActive: event.session.cameraActive,
            companionStatus: event.session.status,
          });
          break;
        }
        case "companion:disconnected": {
          voiceManager.handleCompanionDisconnected(event.sessionId);
          break;
        }
        case "notification": {
          utils.notification.unreadCount.invalidate();
          utils.notification.list.invalidate();
          const n = event.notification;
          if (n.type === "mention" && n.channelId) {
            void utils.message.unread.invalidate();
          }
          const notificationView = getCurrentView();
          const isOpenConversation =
            !!n.conversationId &&
            notificationView.conversationId === n.conversationId &&
            document.visibilityState === "visible" &&
            document.hasFocus();
          if (isOpenConversation && n.messageId) {
            void utils.client.message.markRead
              .mutate({
                conversationId: n.conversationId!,
                lastMessageId: n.messageId,
              })
              .catch(() => utils.message.unread.invalidate());
            break;
          }
          if (n.type === "call_started" && n.conversationId) {
            const storeState = useAppStore.getState();
            const notInThatRoom =
              storeState.voiceConversationId !== n.conversationId &&
              storeState.voiceChannelId === null;
            if (notInThatRoom) {
              soundManager.startRingtone();
              storeState.setIncomingCall({
                conversationId: n.conversationId,
                actorName: n.actor?.name ?? n.actor?.username ?? "Alguém",
                actorAvatar: n.actor?.avatar ?? null,
                notificationId: n.id,
                video: n.content?.includes("de vídeo") === true,
              });
              break;
            }
          }
          if (document.visibilityState === "visible") {
            showNotificationPopup(n);
          }
          soundManager.play("notification");
          // Browser notification when the tab is hidden and permission granted
          if (
            !supportsMobileWebPush && typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            const actorName = n.actor?.name ?? "Alguém";
            const title =
              n.type === "mention"
                ? `${actorName} mencionou você`
                : n.type === "dm"
                  ? `Nova mensagem de ${actorName}`
                  : n.type === "reply"
                    ? `${actorName} respondeu você`
                    : n.type === "group_added"
                      ? "Você foi adicionado a um grupo"
                      : n.type === "group_removed"
                        ? "Você foi removido de um grupo"
                        : n.type === "friend_request"
                          ? `${actorName} enviou um pedido de amizade`
                          : n.type === "call_started"
                            ? `${actorName} iniciou uma chamada`
                            : "Nexora";
            const desktopNotification = new Notification(title, {
              body: n.content ?? undefined,
              icon: "/icon.svg",
              tag: `nexora-${n.id}`,
            });
            desktopNotification.onclick = () => {
              window.focus();
              desktopNotification.close();
              if (n.conversationId) {
                window.location.assign(`/channels/@me/${n.conversationId}`);
              }
            };
          }
          break;
        }
        case "official:announcement": {
          utils.official.list.invalidate();
          utils.official.unreadCount.invalidate();
          soundManager.play("notification");
          // Aviso oficial é a única notificação que entra sempre na frente: o
          // popup aparece no topo da pilha e a conversa sobe na lista de DMs.
          showNotificationPopup(
            toOfficialNotification({ ...event.announcement, isRead: false }),
          );
          if (
            !supportsMobileWebPush && typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            const desktopNotification = new Notification(
              `Nexora Oficial: ${event.announcement.title}`,
              {
                body: event.announcement.content,
                icon: "/icon.svg",
              }
            );
            desktopNotification.onclick = () => {
              window.focus();
              desktopNotification.close();
            };
          }
          break;
        }
        case "poll:update": {
          // Mescla a enquete atualizada na mensagem do store (todos os
          // visualizadores do canal/conversa recebem o mesmo evento).
          const roomKey = event.channelId
            ? channelKey(event.channelId)
            : dmKey(event.conversationId!);
          const current = useAppStore.getState().messages[roomKey];
          const target = current?.find(m => m.id === event.messageId);
          if (target) {
            store.updateMessage({ ...target, poll: event.poll });
          }
          break;
        }
        case "server:refresh":
          utils.server.get.invalidate();
          utils.server.list.invalidate();
          utils.badge.mine.invalidate();
          utils.badge.forUser.invalidate();
          break;
        case "discovery:refresh":
          if (discoveryInvalidateTimer.current !== null) {
            window.clearTimeout(discoveryInvalidateTimer.current);
          }
          discoveryInvalidateTimer.current = window.setTimeout(() => {
            void utils.server.discover.invalidate();
            void utils.server.discoveryCategories.invalidate();
            void utils.admin.searchServers.invalidate();
            void utils.admin.listPartnerServers.invalidate();
            void utils.badge.mine.invalidate();
            void utils.badge.forUser.invalidate();
            discoveryInvalidateTimer.current = null;
          }, 250);
          break;
        case "dm:refresh":
          utils.dm.list.invalidate();
          utils.dm.get.invalidate();
          break;
        case "read:update":
          if (event.userId !== myUserId) break;
          utils.message.unread.invalidate();
          if (event.conversationId) {
            utils.dm.list.invalidate();
            utils.dm.get.invalidate({ conversationId: event.conversationId });
          }
          break;
        case "group:update":
          // Atualiza listas e o grupo aberto (renome, membros, etc).
          utils.dm.list.invalidate();
          utils.group.get.invalidate({ conversationId: event.conversationId });
          break;
        case "friends:refresh":
          utils.friend.list.invalidate();
          break;
        case "stage:hands": {
          const key =
            event.channelId != null ? `c:${event.channelId}` : undefined;
          if (key) {
            useAppStore.getState().setStageHands(key, event.userIds);
          }
          break;
        }
        case "account:restriction_updated": {
          // Atualiza o banner do AppLayout e a aba Status da Conta.
          utils.safety.me.invalidate();
          const previous = lastAccountStatus.current;
          lastAccountStatus.current = event.accountStatus;
          if (event.accountStatus === "suspended") {
            toast.error(
              "⛔ Sua conta foi temporariamente suspensa. Confira o Status da Conta."
            );
          } else if (event.accountStatus === "permanently_banned") {
            toast.error("🚫 Conta banida permanentemente");
          } else if (
            event.accountStatus === "good_standing" &&
            previous &&
            previous !== "good_standing"
          ) {
            toast.success("✅ A restrição da sua conta foi removida");
          } else if (event.accountStatus !== "good_standing") {
            toast.info(
              "O status da sua conta foi atualizado. Confira o Status da Conta."
            );
          }
          break;
        }
        case "session:revoked": {
          // Esta sessão foi encerrada remotamente: derruba queries em
          // voo, limpa todo o cache/credenciais do cliente e sinaliza o
          // AppLayout para exibir a tela de sessão encerrada.
          void queryClient.cancelQueries();
          queryClient.clear();
          window.dispatchEvent(new CustomEvent("nexora:session-revoked"));
          break;
        }
      }
    });

    return () => {
      if (discoveryInvalidateTimer.current !== null) {
        window.clearTimeout(discoveryInvalidateTimer.current);
      }
      off();
      offConnect();
      voiceManager.cleanupVoiceSession();
      realtime.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myUserId]);
}
