export const supportsAndroidPush =
  /Android/i.test(navigator.userAgent) &&
  "serviceWorker" in navigator &&
  "PushManager" in window;

const iosHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const supportsMobileWebPush = supportsAndroidPush ||
  (iosHomeScreen && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window);

type PushClient = {
  pushKey: { query(): Promise<string> };
  subscribe: {
    mutate(input: {
      endpoint: string;
      auth: string;
      p256dh: string;
    }): Promise<unknown>;
  };
};

export async function syncAndroidPush(client: PushClient) {
  if (
    localStorage.getItem("nexora-push-disabled") === "1" ||
    !supportsMobileWebPush ||
    Notification.permission !== "granted"
  )
    return;
  const registration = await navigator.serviceWorker.ready;
  const key = await client.pushKey.query();
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    }));
  const keys = subscription.toJSON().keys;
  if (!keys?.auth || !keys.p256dh)
    throw new Error("A assinatura de notificações está incompleta.");
  await client.subscribe.mutate({
    endpoint: subscription.endpoint,
    auth: keys.auth,
    p256dh: keys.p256dh,
  });
}
