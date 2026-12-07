import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { accountSessions, androidDevices } from "@db/schema";
import { getDb } from "../queries/connection";
import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import type { MobileAlert } from "./androidPush";

export async function sendFirebase(
  users: number[] | "all",
  alert: MobileAlert
) {
  const sent = new Set<string>();
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) return sent;
  const app =
    getApps().find(app => app.name === "android") ??
    initializeApp({ projectId, credential: applicationDefault() }, "android");
  const rows = await getDb()
    .select({
      sessionId: androidDevices.sessionId,
      token: androidDevices.token,
    })
    .from(androidDevices)
    .innerJoin(
      accountSessions,
      eq(accountSessions.id, androidDevices.sessionId)
    )
    .where(
      and(
        isNotNull(androidDevices.token),
        isNull(accountSessions.revokedAt),
        gt(accountSessions.expiresAt, new Date()),
        users === "all" ? undefined : inArray(accountSessions.userId, users)
      )
    );
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500);
    const results = await getMessaging(app).sendEachForMulticast({
      tokens: batch.map(row => row.token!),
      data: { event: JSON.stringify(alert) },
      android: {
        priority: "high",
        ttl: alert.deadline ? Math.max(0, alert.deadline - Date.now()) : 300000,
      },
    });
    await Promise.all(
      results.responses.map(async (result, index) => {
        const row = batch[index];
        if (result.success) sent.add(row.sessionId);
        if (
          result.error?.code === "messaging/registration-token-not-registered"
        ) {
          await getDb()
            .delete(androidDevices)
            .where(
              and(
                eq(androidDevices.sessionId, row.sessionId),
                eq(androidDevices.token, row.token!)
              )
            );
        }
      })
    );
  }
  return sent;
}
