import { sendApple } from "./applePush";
import webpush from "web-push";
import { createHash } from "node:crypto";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../queries/connection";
import { accountSessions, pushDevices, pushIdentity } from "@db/schema";

// Accept only browser-operated push endpoints. The API sends HTTPS requests here.
const endpoint = z
  .string()
  .max(2048)
  .url()
  .refine(value => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (url.hostname === "fcm.googleapis.com" ||
        url.hostname === "web.push.apple.com" ||
        url.hostname === "updates.push.services.mozilla.com")
    );
  });
export const deviceInput = z.object({
  endpoint,
  p256dh: z.string().regex(/^[\w-]{87}$/),
  auth: z.string().regex(/^[\w-]{22}$/),
});

async function loadIdentity() {
  const db = getDb();
  const existing = await db.query.pushIdentity.findFirst();
  if (existing) return existing;
  await db
    .insert(pushIdentity)
    .ignore()
    .values({ id: 1, ...webpush.generateVAPIDKeys() });
  return (await db.query.pushIdentity.findFirst())!;
}
let identity: ReturnType<typeof loadIdentity> | undefined;
export function getPushIdentity() {
  return (identity ??= loadIdentity().catch(error => {
    identity = undefined;
    throw error;
  }));
}
export async function registerDevice(
  sessionId: string,
  device: z.infer<typeof deviceInput>
) {
  const id = createHash("sha256").update(device.endpoint).digest("hex");
  await getDb()
    .insert(pushDevices)
    .values({ ...device, sessionId, id })
    .onDuplicateKeyUpdate({ set: { ...device, sessionId } });
}

export type MobileAlert = {
  kind: "message" | "ring" | "close";
  path: string;
  tag: string;
  deadline?: number;
  conversationId?: number;
  callId?: string;
  callEnded?: boolean;
  video?: boolean;
};
export async function deliverPush(users: number[] | "all", alert: MobileAlert) {
  if (users !== "all" && !users.length) return;
  const db = getDb();
  void sendApple(users, alert).catch(() => console.warn("[push] Apple delivery unavailable"));
  const { sendFirebase } = await import("./firebaseMessaging");
  const sent = await sendFirebase(users, alert).catch(() => {
    console.warn("[push] Firebase unavailable");
    return new Set<string>();
  });
  const subscriptions = await db
    .select({ device: pushDevices })
    .from(pushDevices)
    .innerJoin(accountSessions, eq(pushDevices.sessionId, accountSessions.id))
    .where(
      and(
        users === "all" ? undefined : inArray(accountSessions.userId, users),
        isNull(accountSessions.revokedAt),
        gt(accountSessions.expiresAt, new Date())
      )
    );
  const devices = subscriptions.filter(
    ({ device }) => !sent.has(device.sessionId)
  );
  if (!devices.length) return;
  const { publicKey, privateKey } = await getPushIdentity();
  for (let start = 0; start < devices.length; start += 20) {
    await Promise.all(
      devices.slice(start, start + 20).map(async ({ device }) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: device.endpoint,
              keys: { auth: device.auth, p256dh: device.p256dh },
            },
            JSON.stringify(alert),
            {
              TTL: alert.deadline
                ? Math.max(0, Math.ceil((alert.deadline - Date.now()) / 1000))
                : 300,
              urgency: "high",
              timeout: 8000,
              vapidDetails: {
                subject: "https://nexorachat.cloud",
                publicKey,
                privateKey,
              },
            }
          );
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410)
            await db
              .delete(pushDevices)
              .where(
                and(
                  eq(pushDevices.id, device.id),
                  eq(pushDevices.sessionId, device.sessionId)
                )
              );
          else console.warn("[push] delivery failed", status ?? "network");
        }
      })
    );
  }
}
