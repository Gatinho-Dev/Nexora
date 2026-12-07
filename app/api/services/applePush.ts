import { connect, type ClientHttp2Session } from "node:http2";
import { readFile } from "node:fs/promises";
import { SignJWT, importPKCS8 } from "jose";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { accountSessions, iosDevices } from "@db/schema";
import { getDb } from "../queries/connection";
import type { MobileAlert } from "./androidPush";

let cached: { token: string; until: number } | undefined;
async function authorization(keyId: string, team: string, file: string) {
  if (cached && cached.until > Date.now()) return cached.token;
  const key = await importPKCS8(await readFile(file, "utf8"), "ES256");
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(team)
    .setIssuedAt()
    .sign(key);
  cached = { token, until: Date.now() + 45 * 60000 };
  return token;
}

function transmit(
  client: ClientHttp2Session,
  token: string,
  headers: Record<string, string>,
  body: string
) {
  return new Promise<number>((resolve, reject) => {
    const stream = client.request({
      ":method": "POST",
      ":path": "/3/device/" + token,
      ...headers,
    });
    let status = 0;
    stream.on("response", response => {
      status = Number(response[":status"]);
    });
    stream.on("error", reject);
    stream.setTimeout(10000, () => stream.destroy(new Error("APNs timeout")));
    stream.on("end", () => resolve(status));
    stream.resume();
    stream.end(body);
  });
}

export async function sendApple(users: number[] | "all", alert: MobileAlert) {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_FILE } = process.env;
  if (!APNS_KEY_ID || !APNS_TEAM_ID || !APNS_KEY_FILE) return;
  const ring = alert.kind === "ring";
  const close = alert.kind === "close";
  const db = getDb();
  const rows = await db
    .select({ token: iosDevices.token, sessionId: iosDevices.sessionId })
    .from(iosDevices)
    .innerJoin(accountSessions, eq(accountSessions.id, iosDevices.sessionId))
    .where(
      and(
        eq(iosDevices.kind, ring ? "voip" : "alert"),
        isNull(accountSessions.revokedAt),
        gt(accountSessions.expiresAt, new Date()),
        users === "all" ? undefined : inArray(accountSessions.userId, users)
      )
    );
  if (!rows.length) return;
  const jwt = await authorization(APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_FILE);
  const headers = {
    authorization: "bearer " + jwt,
    "apns-topic": "cloud.nexorachat.ios" + (ring ? ".voip" : ""),
    "apns-push-type": ring ? "voip" : close ? "background" : "alert",
    "apns-priority": close ? "5" : "10",
    "apns-expiration": ring ? "0" : String(Math.floor(Date.now() / 1000) + 300),
  };
  const aps =
    ring || close
      ? { "content-available": 1 }
      : {
          alert: { title: "Nexora", body: "Nova notificação" },
          sound: "default",
        };
  const body = JSON.stringify({ ...alert, aps });
  const client = connect(
    process.env.APNS_SANDBOX === "true"
      ? "https://api.sandbox.push.apple.com"
      : "https://api.push.apple.com"
  );
  client.on("error", () => console.warn("[push] APNs connection failed"));
  try {
    for (const row of rows) {
      const status = await transmit(client, row.token, headers, body);
      if (status === 410)
        await db
          .delete(iosDevices)
          .where(
            and(
              eq(iosDevices.token, row.token),
              eq(iosDevices.sessionId, row.sessionId)
            )
          );
      else if (status !== 200) console.warn("[push] APNs status", status);
    }
  } finally {
    client.close();
  }
}
