type StorageName = "localStorage" | "sessionStorage";

// Every access can throw: when the browser blocks site data, even reading `window.sessionStorage`
// does, and a write does when the storage is full. The SDK has to work without the stored value.

export const getStorageItem = (storage: StorageName, key: string): string | null => {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
};

/** Returns whether the value was stored. */
export const setStorageItem = (storage: StorageName, key: string, value: string): boolean => {
  try {
    window[storage].setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

export const removeStorageItem = (storage: StorageName, key: string): void => {
  try {
    window[storage].removeItem(key);
  } catch {
    // Without access there is nothing to remove
  }
};
