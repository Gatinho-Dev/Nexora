export function iosEvent(value: string): Promise<boolean> | undefined {
  const bridge = window as Window & {
    webkit?: {
      messageHandlers?: {
        nexora?: { postMessage(event: string): Promise<boolean> };
      };
    };
  };
  return bridge.webkit?.messageHandlers?.nexora?.postMessage(value);
}
