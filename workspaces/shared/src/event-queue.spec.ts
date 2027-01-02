import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventRequest } from "./api";
import { enqueueEvent } from "./event-queue";
import { log } from "./log";

const LOCAL_STORAGE_KEY = "flows-events-queue";
const RETRY_INTERVAL_MS = 10_000;

const customFetch = vi.fn<typeof fetch>();
const sentEvents = (): unknown[] =>
  customFetch.mock.calls.map(([, init]) => JSON.parse(init?.body as string).name);

const enqueue = (
  name: EventRequest["name"],
  properties?: EventRequest["properties"],
): Promise<void> =>
  enqueueEvent({
    event: {
      name,
      properties,
      organizationId: "org",
      environment: "prod",
      userId: "user",
      signature: undefined,
    },
    apiContext: { apiUrl: "https://api.example.com", version: "test" },
    customFetch,
  });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  customFetch.mockImplementation(() => Promise.resolve(new Response("{}")));
  vi.spyOn(log, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const blockStorage = (): void => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Access is denied for this document.", "SecurityError");
  });
};
/** Returns a function that makes room in the storage again. */
const fillStorage = (): (() => void) => {
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  });
  return () => setItem.mockRestore();
};

describe("enqueueEvent", () => {
  it.each([
    ["with storage", () => {}],
    ["when the browser blocks the storage", blockStorage],
    ["when the storage is full", fillStorage],
  ])("should send each event once and in order %s", async (_, prepareStorage) => {
    prepareStorage();
    await Promise.all([enqueue("transition"), enqueue("tour-update")]);
    await vi.waitFor(() => expect(sentEvents()).toEqual(["transition", "tour-update"]));

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS * 2);
    expect(sentEvents()).toHaveLength(2);
  });

  it.each([
    ["with storage", () => {}],
    ["when the browser blocks the storage", blockStorage],
  ])("should retry a failed event %s", async (_, prepareStorage) => {
    prepareStorage();
    customFetch.mockRejectedValueOnce(new Error("Offline"));
    await enqueue("transition");
    expect(sentEvents()).toEqual(["transition"]);

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS);
    expect(sentEvents()).toEqual(["transition", "transition"]);

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS * 2);
    expect(sentEvents()).toHaveLength(2);
  });

  it("should keep the order when a full storage has room again", async () => {
    const freeStorage = fillStorage();
    customFetch.mockRejectedValueOnce(new Error("Offline"));
    await enqueue("transition");
    freeStorage();
    await enqueue("tour-update");
    expect(sentEvents()).toEqual(["transition", "transition", "tour-update"]);
  });

  it.each([
    ["with storage", () => {}],
    ["when the browser blocks the storage", blockStorage],
  ])(
    "should drop an event that can't be serialized and send the others %s",
    async (_, prepareStorage) => {
      prepareStorage();
      const circular: Record<string, unknown> = {};
      circular.self = circular;

      customFetch.mockRejectedValueOnce(new Error("Offline"));
      await enqueue("transition");
      await enqueue("set-state-memory", { value: circular });
      expect(log.error).toHaveBeenCalledWith(
        "Failed to add event to the queue",
        expect.any(TypeError),
      );
      await enqueue("tour-update");
      expect(sentEvents()).toEqual(["transition", "transition", "tour-update"]);

      await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS * 2);
      expect(sentEvents()).toHaveLength(3);
    },
  );

  it("should not send events during a server render", async () => {
    vi.stubGlobal("window", undefined);
    await enqueue("transition");
    vi.unstubAllGlobals();
    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS);
    expect(sentEvents()).toEqual([]);
  });

  it("should keep an event in the storage until it's sent", async () => {
    customFetch.mockRejectedValueOnce(new Error("Offline"));
    await enqueue("transition");
    expect(JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? "[]")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS);
    expect(JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? "[]")).toEqual([]);
  });
});
