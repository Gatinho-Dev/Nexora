import { iosRouter } from "./iosRouter";
import { androidRouter } from "./androidRouter";
import { authRouter } from "./auth-router";
import { accountRouter } from "./accountRouter";
import { serverRouter } from "./serverRouter";
import { messageRouter, forumRouter } from "./messageRouter";
import { friendRouter } from "./friendRouter";
import { dmRouter } from "./dmRouter";
import { groupRouter } from "./groupRouter";
import { notificationRouter } from "./notificationRouter";
import { officialRouter } from "./officialRouter";
import { badgeRouter } from "./badgeRouter";
import { adminRouter } from "./adminRouter";
import { safetyRouter } from "./safetyRouter";
import { uptimeRouter } from "./uptimeRouter";
import { integrationsRouter } from "./integrationsRouter";
import { threadRouter, announceRouter, webhookRouter } from "./communityRouters";
import { pollRouter } from "./pollRouter";
import { embedRouter } from "./embedRouter";
import { commandRouter } from "./services/commandRouter";
import { botRouter } from "./botRouter";
import { createRouter, publicQuery } from "./middleware";
import { advancedRouter } from "./advanced/router";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  account: accountRouter,
  server: serverRouter,
  message: messageRouter,
  forum: forumRouter,
  friend: friendRouter,
  dm: dmRouter,
  group: groupRouter,
  notification: notificationRouter,
  ios: iosRouter,
  android: androidRouter,
  official: officialRouter,
  badge: badgeRouter,
  admin: adminRouter,
  safety: safetyRouter,
  uptime: uptimeRouter,
  integrations: integrationsRouter,
  threads: threadRouter,
  poll: pollRouter,
  command: commandRouter,
  advanced: advancedRouter,
  embed: embedRouter,
  announce: announceRouter,
  webhook: webhookRouter,
  bot: botRouter,
});

export type AppRouter = typeof appRouter;
