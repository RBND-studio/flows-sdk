import type { ApiContext } from "./api";
import { getApi, type EventRequest } from "./api";
import { log } from "./log";
import { getStorageItem, setStorageItem } from "./storage";
import type { CustomFetch } from "./types";

const LOCAL_STORAGE_KEY = "flows-events-queue";

type EventQueueItem = {
  id: string;
  event: EventRequest;
  apiContext: Omit<ApiContext, "customFetch">;
};

type EnqueueEventProps = Omit<EventQueueItem, "id"> & {
  customFetch?: CustomFetch;
};

export const enqueueEvent = ({
  customFetch,
  ...serializableData
}: EnqueueEventProps): Promise<void> => {
  // On a server the queue in memory would be shared by all users
  if (typeof window === "undefined") return Promise.resolve();

  const eventWithId: EventQueueItem = {
    id: crypto.randomUUID(),
    ...serializableData,
  };

  addToQueue(eventWithId);

  return sendEvents(customFetch);
};

let isSending = false;
let hasPendingRun = false;
let retryInterval: ReturnType<typeof setInterval> | undefined;

const RETRY_INTERVAL_MS = 10_000;

/**
 * This function is called automatically when sendEvent is called
 * It is also called on init after the blocks are fetched to send pending messages from previous page load
 */
export const sendEvents = async (customFetch?: CustomFetch): Promise<void> => {
  if (isSending) {
    hasPendingRun = true;
    return;
  }

  isSending = true;

  try {
    const queue = getQueue();

    for (const item of queue) {
      await getApi({ ...item.apiContext, customFetch })
        .sendEvent(item.event)
        .then(() => {
          removeFromQueue(item.id);
        })
        .catch((err) => {
          log.error("Failed to send event, will retry later", err);
        });
    }
  } finally {
    isSending = false;

    if (hasPendingRun) {
      hasPendingRun = false;
      void sendEvents(customFetch);
    } else {
      if (getQueue().length > 0) {
        if (retryInterval === undefined) {
          retryInterval = setInterval(() => {
            void sendEvents(customFetch);
          }, RETRY_INTERVAL_MS);
        }
      } else {
        clearInterval(retryInterval);
        retryInterval = undefined;
      }
    }
  }
};

// Events that can't be stored, because the browser blocks the storage or it's full. They are sent
// after the stored ones, but don't survive a page load.
let memoryQueue: EventQueueItem[] = [];

const getQueue = (): EventQueueItem[] => [...getStoredQueue(), ...memoryQueue];

const addToQueue = (data: EventQueueItem): void => {
  try {
    const newQueue = JSON.stringify([...getStoredQueue(), data]);
    // Stored events are sent first, so an event has to wait in memory behind the ones already there
    const isStored =
      memoryQueue.length === 0 && setStorageItem("localStorage", LOCAL_STORAGE_KEY, newQueue);
    if (!isStored) memoryQueue.push(data);
  } catch (err) {
    // Properties can hold any value from the app, and one that can't be serialized can't be sent
    log.error("Failed to add event to the queue", err);
  }
};

const removeFromQueue = (id: string): void => {
  memoryQueue = memoryQueue.filter((item) => item.id !== id);
  const newQueue = getStoredQueue().filter((item) => item.id !== id);
  setStorageItem("localStorage", LOCAL_STORAGE_KEY, JSON.stringify(newQueue));
};

const getStoredQueue = (): EventQueueItem[] => {
  const storedValue = getStorageItem("localStorage", LOCAL_STORAGE_KEY);
  if (!storedValue) return [];
  try {
    const result = JSON.parse(storedValue) as EventQueueItem[];
    return Array.isArray(result) ? result : [];
  } catch (err) {
    log.error("Failed to get event queue from local storage", err);
    return [];
  }
};
