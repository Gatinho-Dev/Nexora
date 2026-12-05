import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { realtime } from "./ws";

vi.mock("./endpoints", () => ({ websocketUrl: () => "ws://example.test/ws" }));

class MockSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static instances: MockSocket[] = [];
  readyState = MockSocket.CONNECTING;
  onopen = vi.fn();
  onclose = vi.fn();
  onmessage = vi.fn<(event: { data: string }) => void>();

  constructor() {
    MockSocket.instances.push(this);
  }

  close() {
    this.readyState = 3;
  }

  open() {
    this.readyState = MockSocket.OPEN;
    this.onopen();
  }
}

describe("realtime reconnect", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockSocket.instances = [];
    vi.stubGlobal("WebSocket", MockSocket);
  });

  afterEach(() => {
    realtime.disconnect();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ignores delayed events from the previous session", () => {
    realtime.connect();
    const previous = MockSocket.instances[0];
    previous.open();
    realtime.disconnect();
    realtime.connect();
    const current = MockSocket.instances[1];
    current.open();

    const handle = vi.fn();
    const unsubscribe = realtime.on(handle);
    try {
      previous.onmessage({ data: '{"t":"pong"}' });
      previous.onclose();
      expect(handle).not.toHaveBeenCalled();
      expect(realtime.connected).toBe(true);

      current.onmessage({ data: '{"t":"pong"}' });
      expect(handle).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
    }
  });

  it("does not open another socket when reconnecting manually during backoff", async () => {
    realtime.connect();
    const previous = MockSocket.instances[0];
    previous.close();
    previous.onclose();

    const ready = realtime.waitUntilConnected();
    MockSocket.instances[1].open();
    await ready;
    vi.advanceTimersByTime(16000);
    expect(MockSocket.instances).toHaveLength(2);
    expect(realtime.connected).toBe(true);
  });
});
