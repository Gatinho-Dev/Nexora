import { and, eq, like, or } from "drizzle-orm";
import * as schema from "@db/schema";
import { getDb } from "../queries/connection";
import {
  getEffectiveChannelPermissions,
  getMemberPermissions,
} from "../utils/permissions";
import { isPlatformAdmin } from "../utils/platformAuth";
import type { User } from "@db/schema";

/** True when a stored media URL points at this file id. */
export function storedUrlRefersToFile(
  url: string | null | undefined,
  fileId: number
): boolean {
  if (!url || !Number.isSafeInteger(fileId) || fileId <= 0) return false;
  const suffix = `/api/files/${fileId}`;
  return url === suffix || url.endsWith(suffix);
}

function fileUrlMatch(column: unknown, fileId: number) {
  const suffix = `/api/files/${fileId}`;
  return or(eq(column as never, suffix), like(column as never, `%${suffix}`));
}

async function conversationMember(
  userId: number,
  conversationId: number
): Promise<boolean> {
  const row = await getDb().query.conversationMembers.findFirst({
    where: and(
      eq(schema.conversationMembers.conversationId, conversationId),
      eq(schema.conversationMembers.userId, userId)
    ),
  });
  return !!row;
}

async function canViewChannel(
  userId: number,
  channelId: number
): Promise<boolean> {
  const channel = await getDb().query.channels.findFirst({
    where: eq(schema.channels.id, channelId),
  });
  if (!channel) return false;
  const perms = await getEffectiveChannelPermissions(userId, channel);
  return !!perms?.has("VIEW_CHANNEL");
}

/**
 * Autoriza o download de `/api/files/:id`.
 *
 * Arquivos recém-enviados só o autor (e a administração) lêem. Depois de
 * publicados, o acesso segue o recurso que os referencia: anexo de mensagem,
 * avatar/banner, ícone de servidor, som do soundboard ou clipe pessoal.
 */
export async function canAccessFile(
  viewer: User,
  file: { id: number; uploaderId: number }
): Promise<boolean> {
  if (viewer.id === file.uploaderId) return true;
  if (isPlatformAdmin(viewer)) return true;

  const db = getDb();
  const fileId = file.id;

  const [avatarOwner] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      or(
        fileUrlMatch(schema.users.avatar, fileId),
        fileUrlMatch(schema.users.banner, fileId)
      )
    )
    .limit(1);
  if (avatarOwner) return true;

  const [serverAsset] = await db
    .select({ id: schema.servers.id })
    .from(schema.servers)
    .where(
      or(
        fileUrlMatch(schema.servers.iconUrl, fileId),
        fileUrlMatch(schema.servers.bannerUrl, fileId)
      )
    )
    .limit(1);
  if (serverAsset) return true;

  const group = await db.query.conversations.findFirst({
    where: fileUrlMatch(schema.conversations.avatarUrl, fileId),
  });
  if (group && (await conversationMember(viewer.id, group.id))) return true;

  const bot = await db.query.bots.findFirst({
    where: fileUrlMatch(schema.bots.avatarUrl, fileId),
  });
  if (bot && (await getMemberPermissions(viewer.id, bot.serverId))) return true;

  const webhook = await db.query.webhooks.findFirst({
    where: fileUrlMatch(schema.webhooks.avatarUrl, fileId),
  });
  if (webhook && (await canViewChannel(viewer.id, webhook.channelId))) {
    return true;
  }

  const attachments = await db
    .select({
      channelId: schema.messages.channelId,
      conversationId: schema.messages.conversationId,
    })
    .from(schema.attachments)
    .innerJoin(
      schema.messages,
      eq(schema.messages.id, schema.attachments.messageId)
    )
    .where(eq(schema.attachments.fileId, fileId));

  for (const attachment of attachments) {
    if (
      attachment.channelId &&
      (await canViewChannel(viewer.id, attachment.channelId))
    ) {
      return true;
    }
    if (
      attachment.conversationId &&
      (await conversationMember(viewer.id, attachment.conversationId))
    ) {
      return true;
    }
  }

  const sound = await db.query.soundboardSounds.findFirst({
    where: eq(schema.soundboardSounds.fileId, fileId),
  });
  if (sound && (await getMemberPermissions(viewer.id, sound.serverId))) {
    return true;
  }

  const clip = await db.query.audioClips.findFirst({
    where: eq(schema.audioClips.fileId, fileId),
  });
  if (clip && clip.userId === viewer.id) return true;

  return false;
}
