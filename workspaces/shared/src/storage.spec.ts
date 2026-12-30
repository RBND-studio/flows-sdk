import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStorageItem, removeStorageItem, setStorageItem } from "./storage";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(["localStorage", "sessionStorage"] as const)("%s", (storage) => {
  it("should set, get and remove an item", () => {
    expect(getStorageItem(storage, "key")).toBeNull();
    expect(setStorageItem(storage, "key", "value")).toBe(true);
    expect(window[storage].getItem("key")).toBe("value");
    expect(getStorageItem(storage, "key")).toBe("value");
    removeStorageItem(storage, "key");
    expect(getStorageItem(storage, "key")).toBeNull();
  });

  it("should not throw when the browser blocks the storage", () => {
    vi.spyOn(window, storage, "get").mockImplementation(() => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    });
    expect(getStorageItem(storage, "key")).toBeNull();
    expect(setStorageItem(storage, "key", "value")).toBe(false);
    expect(() => removeStorageItem(storage, "key")).not.toThrow();
  });

  it("should not throw when the storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    expect(setStorageItem(storage, "key", "value")).toBe(false);
  });
});
