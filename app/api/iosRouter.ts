import { z } from "zod";
import { and, eq, or } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { iosDevices } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

const token = z.string().regex(/^(?:[0-9a-f]{2}){16,100}$/);
export const iosRouter = createRouter({
  register: authedQuery
    .input(
      z.object({
        tokens: z.object({ alert: token.optional(), voip: token.optional() }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const sessionId = ctx.sessionId;
      if (!sessionId) throw new TRPCError({ code: "UNAUTHORIZED" });
      await getDb().transaction(async tx => {
        for (const [kind, value] of Object.entries(input.tokens)) {
          if (!value) continue;
          await tx
            .delete(iosDevices)
            .where(
              or(
                eq(iosDevices.token, value),
                and(
                  eq(iosDevices.sessionId, sessionId),
                  eq(iosDevices.kind, kind)
                )
              )
            );
          await tx.insert(iosDevices).values({ kind, token: value, sessionId });
        }
      });
      return { ok: true };
    }),
});
