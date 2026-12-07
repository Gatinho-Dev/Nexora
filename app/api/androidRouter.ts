import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { accountSessions, androidDevices } from "@db/schema";
import { authedQuery, publicQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";
import { ringingCall, declineDmCall } from "./realtime";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const key = z.string().regex(/^[a-f0-9]{64}$/);
const token = z.string().min(20).max(1024);
const denied = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "Vínculo inválido ou expirado.",
  });

export const androidRouter = createRouter({
  ticket: authedQuery.mutation(async ({ ctx }) => {
    if (!ctx.sessionId) throw denied();
    const raw = randomBytes(32).toString("hex");
    const values = {
      ticket: digest(raw),
      until: new Date(Date.now() + 120000),
    };
    await getDb()
      .insert(androidDevices)
      .values({ sessionId: ctx.sessionId, ...values })
      .onDuplicateKeyUpdate({ set: values });
    return raw;
  }),
  unlink: authedQuery.mutation(async ({ ctx }) => {
    if (!ctx.sessionId) throw denied();
    await getDb()
      .delete(androidDevices)
      .where(eq(androidDevices.sessionId, ctx.sessionId));
    return { ok: true };
  }),
  bind: publicQuery
    .input(z.object({ ticket: key, secret: key, token }))
    .mutation(async ({ input }) => {
      await getDb().transaction(async tx => {
        const [row] = await tx
          .select({ session: androidDevices.sessionId })
          .from(androidDevices)
          .innerJoin(
            accountSessions,
            eq(accountSessions.id, androidDevices.sessionId)
          )
          .where(
            and(
              eq(androidDevices.ticket, digest(input.ticket)),
              gt(androidDevices.until, new Date()),
              isNull(accountSessions.revokedAt),
              gt(accountSessions.expiresAt, new Date())
            )
          )
          .for("update");
        if (!row) throw denied();
        await tx
          .delete(androidDevices)
          .where(
            and(
              eq(androidDevices.token, input.token),
              ne(androidDevices.sessionId, row.session)
            )
          );
        await tx
          .update(androidDevices)
          .set({
            ticket: null,
            until: null,
            secret: digest(input.secret),
            token: input.token,
            answer: null,
            callId: null,
          })
          .where(eq(androidDevices.sessionId, row.session));
      });
      return { ok: true };
    }),
  refresh: publicQuery
    .input(z.object({ secret: key, token }))
    .mutation(async ({ input }) => {
      await getDb()
        .update(androidDevices)
        .set({ token: input.token })
        .where(eq(androidDevices.secret, digest(input.secret)));
      return { ok: true };
    }),
  callAction: publicQuery
    .input(
      z.object({
        secret: key,
        conversationId: z.number().int().positive(),
        callId: z.string().uuid(),
        action: z.enum(["check", "answer", "decline"]),
      })
    )
    .mutation(async ({ input }) => {
      const [session] = await getDb()
        .select({ userId: accountSessions.userId, id: accountSessions.id })
        .from(androidDevices)
        .innerJoin(
          accountSessions,
          eq(androidDevices.sessionId, accountSessions.id)
        )
        .where(
          and(
            eq(androidDevices.secret, digest(input.secret)),
            isNull(accountSessions.revokedAt),
            gt(accountSessions.expiresAt, new Date())
          )
        );
      if (
        !session ||
        ringingCall(input.conversationId, session.userId)?.callId !==
          input.callId
      )
        throw denied();
      if (input.action === "decline")
        await declineDmCall(session.userId, input.conversationId, input.callId);
      if (input.action !== "answer") return { ok: true };
      const answer = randomBytes(32).toString("hex");
      await getDb()
        .update(androidDevices)
        .set({ answer: digest(answer), callId: input.callId })
        .where(eq(androidDevices.secret, digest(input.secret)));
      return { answer };
    }),
  consumeAnswer: authedQuery
    .input(z.object({ answer: key, callId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.sessionId) throw denied();
      const [result] = await getDb()
        .update(androidDevices)
        .set({ answer: null, callId: null })
        .where(
          and(
            eq(androidDevices.sessionId, ctx.sessionId),
            eq(androidDevices.answer, digest(input.answer)),
            eq(androidDevices.callId, input.callId)
          )
        );
      return result.affectedRows === 1;
    }),
});
