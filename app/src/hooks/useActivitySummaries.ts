import type { RichPresenceActivityDTO } from "@contracts/types";
import { trpc } from "@/providers/trpc";

// integrations.presenceSummary accepts at most 100 users per request.
const MAX_USERS = 100;

export function useActivitySummaries(userIds: number[]) {
  const batches = trpc.useQueries(router => {
    const requests = [];
    for (let i = 0; i < userIds.length; i += MAX_USERS) {
      requests.push(
        router.integrations.presenceSummary(
          { userIds: userIds.slice(i, i + MAX_USERS) },
          { staleTime: 30_000, refetchInterval: 60_000 }
        )
      );
    }
    return requests;
  });

  const summaries: Record<number, RichPresenceActivityDTO | null> = {};
  for (const batch of batches) Object.assign(summaries, batch.data);
  return summaries;
}
