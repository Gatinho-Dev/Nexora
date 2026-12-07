import { iosEvent } from "@/lib/ios";
import { syncAndroidPush, supportsMobileWebPush } from "@/lib/androidPush";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ModalLoadingFallback } from "@/components/modals/ModalLoadingFallback";
import * as Dialog from "@radix-ui/react-dialog";
import { MobileSidebarSlot } from "@/lib/appOutletContext";
import "./Workspace.css";
import { Outlet, useLocation, useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { useRealtime } from "@/hooks/useRealtime";
import { useAppStore } from "@/store/useAppStore";
import { ServerRail } from "@/components/ServerRail";
import { ContextMenu, type ContextMenuState } from "@/components/ContextMenu";
import { ProfileCard } from "@/components/ProfileCard";
import { QuickSwitcherModal } from "@/components/modals/QuickSwitcherModal";
import { ShortcutsModal } from "@/components/modals/ShortcutsModal";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { VoiceMediaRenderer } from "@/components/voice/VoiceMediaRenderer";
import { IncomingCallToast } from "@/components/voice/IncomingCallToast";
import { NotificationPopupHost } from "@/components/NotificationPopupHost";
import { VoiceConnectionBar } from "@/components/mobile/VoiceConnectionBar";
import { useVoiceCallView } from "@/hooks/useVoiceCallView";
import { PermanentBanScreen } from "@/components/safety/PermanentBanScreen";
import { SessionRevokedScreen } from "@/components/settings/SessionRevokedScreen";
import { ReportHost } from "@/components/safety/ReportHost";
import type { SettingsTab } from "@/components/modals/UserSettingsModal";

const UserSettingsModal = lazy(() =>
  import("@/components/modals/UserSettingsModal").then((module) => ({
    default: module.UserSettingsModal,
  }))
);

import { OPEN_SETTINGS_EVENT } from "@/lib/openUserSettings";
import { MigrationBanner } from "@/components/MigrationBanner";
import { GlobalMessageBanner } from "@/components/GlobalMessageBanner";
import { BottomNav, type MobileTab } from "@/components/mobile/BottomNav";
import { YouSheet } from "@/components/mobile/YouSheet";
import { NotificationsSheet } from "@/components/mobile/NotificationsSheet";
import { ServersSheet } from "@/components/mobile/ServersSheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { toast } from "sonner";
import { TriangleAlert } from "lucide-react";
import { NexoraLogo } from "@/components/NexoraBrand";
import { NexoraOrb } from "@/components/effects/NexoraOrb";
import { Seo } from "@/lib/seo";

export function AppLayout() {
  const { user, isLoading } = useAuth({ redirectOnUnauthenticated: true });
  useRealtime(user?.id);
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const mobileNavOpen = useAppStore(s => s.mobileNavOpen);
  const setMobileNavOpen = useAppStore(s => s.setMobileNavOpen);
  const [drawerSlot, setDrawerSlot] = useState<HTMLDivElement | null>(null);
  const menuOpener = useRef<HTMLElement | null>(null);
  const setMembersOpen = useAppStore(s => s.setMembersOpen);
  const hasIntegrationReturn = (() => {
    const params = new URLSearchParams(location.search);
    return params.has("integration") && params.has("status");
  })();

  // Global modals and context menu state
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [activeProfileUserId, setActiveProfileUserId] = useState<number | null>(
    null
  );
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(hasIntegrationReturn);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(
    hasIntegrationReturn ? "connections" : "account"
  );
  useEffect(() => {
    const openSettings = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: SettingsTab }>).detail?.tab;
      if (tab) setSettingsTab(tab);
      setSettingsOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, openSettings);
    return () =>
      window.removeEventListener(OPEN_SETTINGS_EVENT, openSettings);
  }, []);
  const [mobileTab, setMobileTab] = useState<MobileTab | null>(null);
  useEffect(() => {
    const open = () => setMobileTab("servers");
    window.addEventListener("nexora:open-servers", open);
    return () => window.removeEventListener("nexora:open-servers", open);
  }, []);

  // Esta sessão foi revogada remotamente (evento `session:revoked`).
  const [sessionRevoked, setSessionRevoked] = useState(false);
  useEffect(() => {
    const show = () => setSessionRevoked(true);
    window.addEventListener("nexora:session-revoked", show);
    return () => window.removeEventListener("nexora:session-revoked", show);
  }, []);

  useEffect(() => { if (user?.id) void iosEvent("ready"); }, [user?.id]);
  const pushClient = trpc.useUtils().client.notification;
  useEffect(() => {
    if (!user?.id || !supportsMobileWebPush) return;
    const sync = () => {
      if (!document.hidden) void syncAndroidPush(pushClient).catch(() =>
        toast.error("Falha ao ativar notificações. Tente novamente em Configurações."));
    };
    sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [user?.id, pushClient]);

  // Solicita a permissão nativa assim que a sessão autenticada estiver pronta.
  // Alguns navegadores exigem um gesto do usuário; nesses casos, o toast vira
  // um fallback clicável para abrir o mesmo pedido de permissão.
  useEffect(() => {
    if (isLoading || !user) return;
    if (
      typeof Notification === "undefined" ||
      Notification.permission !== "default"
    ) {
      return;
    }

    const sessionKey = "nexora-notification-permission-requested";
    if (sessionStorage.getItem(sessionKey) === "1") return;
    sessionStorage.setItem(sessionKey, "1");

    let cancelled = false;
    const showPermissionFallback = () => {
      if (cancelled) return;
      toast("Ative as notificações do Nexora no seu navegador.", {
        duration: 15_000,
        action: {
          label: "Ativar",
          onClick: () => {
            void Notification.requestPermission().then(() => syncAndroidPush(pushClient)).catch(showPermissionFallback);
          },
        },
      });
    };

    void Notification.requestPermission()
      .then(permission => {
        if (permission === "default") showPermissionFallback();
        if (permission === "granted") return syncAndroidPush(pushClient);
      })
      .catch(showPermissionFallback);

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, pushClient]);
  const keyboardOffset = useKeyboardOffset(true);
  const quickSwitcherOpen = useAppStore(st => st.quickSwitcherOpen);
  const wsConnected = useAppStore(st => st.wsConnected);
  const { inCall, viewingCall } = useVoiceCallView();

  // Sync unread counters
  const unread = trpc.message.unread.useQuery(undefined, { enabled: !!user });
  const safety = trpc.safety.me.useQuery(undefined, { enabled: !!user });

  // Keep the sensitive-media preference in sync with the server.
  useEffect(() => {
    if (safety.data) {
      useAppStore
        .getState()
        .setSensitiveMediaPref(safety.data.safety.sensitiveMediaPref);
    }
  }, [safety.data]);

  useEffect(() => {
    if (unread.data) {
      useAppStore
        .getState()
        .setUnread(
          unread.data.channels,
          unread.data.conversations,
          unread.data.channelDetails,
        );
    }
  }, [unread.data]);

  // Close mobile drawers on navigation
  useEffect(() => {
    setMobileNavOpen(false);
    setMembersOpen(false);
  }, [location.pathname, isMobile, setMobileNavOpen, setMembersOpen]);

  if (isLoading || !user) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-chat text-foreground">
        <NexoraOrb state="connecting" size={64} label="Carregando Nexora" className="mb-4" />
        <p className="text-sm font-medium text-muted2 animate-pulse">
          Carregando Nexora...
        </p>
      </div>
    );
  }

  const inVoiceCall = inCall;
  const mobileBottomPadding =
    !inVoiceCall
      ? "pb-[calc(68px+env(safe-area-inset-bottom))] md:pb-0"
      : viewingCall
        ? ""
        : "pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0";

  // Server-side enforced ban — presentation only.
  if (safety.data?.safety.accountStatus === "permanently_banned") {
    return <PermanentBanScreen severeStrikes={safety.data.safety.severeStrikes} />;
  }

  const inServer =
    location.pathname.startsWith("/channels/") &&
    !location.pathname.startsWith("/channels/@me");
  // Top bar mobile só onde não há header próprio com menu/voltar.
  const inDmConversation = /^\/channels\/@me\/\d+/.test(location.pathname);
  const showMobileTopBar = !inServer && !inDmConversation;

  function inferTab(pathname: string): MobileTab {
    if (pathname === "/explore") return "servers";
    if (pathname.startsWith("/channels/@me")) return "home";
    if (pathname.startsWith("/channels/")) return "servers";
    return "home";
  }

  function handleMobileTab(tab: MobileTab) {
    if (tab === "home") {
      navigate("/channels/@me");
      setMobileTab(null);
      return;
    }
    // sheets toggle; navigating away closes overlays
    setMobileTab(prev => (prev === tab ? null : tab));
  }

  const handleOpenContextMenu = (
    e: React.MouseEvent,
    type: "user" | "channel",
    id: number
  ) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, type, id });
  };

  return (
    <div className="nexora-workspace flex h-[100dvh] flex-col overflow-hidden bg-rail text-foreground">
      <Seo noindex canonicalPath="/channels/@me" />
      <MigrationBanner />
      <GlobalMessageBanner />

      <div className="flex min-h-0 flex-1">
      {/* Desktop Rail */}
      {!isMobile && <ServerRail />}

      {/* Mobile Drawer */}
      {isMobile && (
        <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
            <Dialog.Content
              aria-describedby={undefined}
              className="nexora-mobile-drawer fixed inset-y-0 left-0 z-40 flex max-w-[calc(100vw-12px)] flex-col bg-sidebar text-foreground shadow-2xl"
              onOpenAutoFocus={() => { menuOpener.current = document.activeElement as HTMLElement; }}
              onCloseAutoFocus={event => {
                event.preventDefault();
                menuOpener.current?.focus();
              }}
            >
              <div className="flex min-h-12 items-center justify-between border-b border-border px-3">
                <Dialog.Title className="font-semibold">Navegação</Dialog.Title>
                <Dialog.Close aria-label="Fechar menu" className="grid size-11 place-items-center rounded-lg text-muted2 hover:bg-hov">
                  <X size={18} aria-hidden />
                </Dialog.Close>
              </div>
              <div className="flex min-h-0 flex-1">
                <ServerRail />
                <div ref={setDrawerSlot} className="mobile-drawer-slot flex min-w-0 empty:hidden" />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          mobileBottomPadding
        )}
        style={
          keyboardOffset > 0
            ? ({ "--kb": `${keyboardOffset}px`, marginBottom: "var(--kb)" } as React.CSSProperties)
            : undefined
        }
      >
        {safety.data?.safety.accountStatus === "suspended" && (
          <button
            onClick={() => { setSettingsTab("standing"); setSettingsOpen(true); }}
            className="flex items-center justify-center gap-2 bg-red-500/15 px-3 py-2 text-left text-xs font-semibold text-red-200 hover:bg-red-500/20"
            aria-label="Conta suspensa: consulte o Status da Conta"
          >
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">
              Uma ação foi aplicada à sua conta — confira em Configurações → Status da Conta.
            </span>
          </button>
        )}
        {/* Offline banner */}
        {!wsConnected && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200 md:hidden"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
            Sem conexão — reconectando…
          </div>
        )}
        {/* Mobile top bar — só nas telas sem header próprio (home, requests,
            oficial). Em servidores e conversas o header da tela é único. */}
        {showMobileTopBar && (
          <div className="flex h-14 items-center gap-1 border-b border-border bg-sidebar/95 px-2 text-foreground backdrop-blur-xl md:hidden">
            <button
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="flex h-11 w-11 items-center justify-center rounded-md text-muted2 hover:bg-hov hover:text-foreground"
              aria-label={mobileNavOpen ? "Fechar menu" : "Abrir menu"}
              aria-haspopup="dialog"
              aria-expanded={mobileNavOpen}
              title="Menu"
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
            <button
              onClick={() => navigate("/channels/@me")}
              className="flex items-center gap-2 min-w-0"
              aria-label="Ir para o início da Nexora"
              title="Nexora"
            >
              <NexoraLogo surface="light" className="h-6 w-[112px] dark:hidden" decorative />
              <NexoraLogo surface="dark" className="hidden h-6 w-[112px] dark:block" decorative />
            </button>
          </div>
        )}

        <MobileSidebarSlot.Provider value={drawerSlot}>
          <Outlet
            context={{
              onOpenContextMenu: handleOpenContextMenu,
              onOpenProfile: setActiveProfileUserId,
            }}
          />
        </MobileSidebarSlot.Provider>
      </div>

      {/* Mobile navigation layer */}
      {isMobile && !inVoiceCall && (
        <BottomNav
          activeTab={mobileTab ?? inferTab(location.pathname)}
          onTabChange={handleMobileTab}
        />
      )}
      <VoiceConnectionBar />
      <YouSheet open={mobileTab === "you"} onClose={() => setMobileTab(null)} />
      <NotificationsSheet open={mobileTab === "notifications"} onClose={() => setMobileTab(null)} />
      <ServersSheet open={mobileTab === "servers"} onClose={() => setMobileTab(null)} />

      {/* Global Modals & Context Menus */}
      <ContextMenu
        menuState={contextMenu}
        onClose={() => setContextMenu(null)}
        onOpenProfile={setActiveProfileUserId}
      />
      <ProfileCard
        userId={activeProfileUserId}
        onClose={() => setActiveProfileUserId(null)}
      />
      <QuickSwitcherModal
        open={quickSwitcherOpen}
        onOpenChange={v => useAppStore.getState().setQuickSwitcherOpen(v)}
      />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ReportHost />
      {settingsOpen && <Suspense fallback={<ModalLoadingFallback label="Carregando configurações…" />}>
        <UserSettingsModal
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialTab={settingsTab}
        />
      </Suspense>}
      <IncomingCallToast />
      <NotificationPopupHost />
      <VoiceMediaRenderer myUserId={user.id} />
      {sessionRevoked && <SessionRevokedScreen />}
      </div>
    </div>
  );
}
