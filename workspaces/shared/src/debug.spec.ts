import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  debugEnabledSessionStorageKey,
  getDefaultDebugEnabled,
  getDefaultDebugPanelPosition,
  isDebugShortcut,
} from "./debug";

const USER_AGENTS = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  ipad: "Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X)",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  linux: "Mozilla/5.0 (X11; Linux x86_64)",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getDefaultDebugEnabled", () => {
  const stubOrigin = (origin: string): void => {
    vi.stubGlobal("location", { origin });
  };

  beforeEach(() => {
    sessionStorage.clear();
  });

  it.each(["http://localhost", "http://localhost:3000", "https://localhost:8443"])(
    "should be on by default on %s",
    (origin) => {
      stubOrigin(origin);
      expect(getDefaultDebugEnabled()).toBe(true);
    },
  );

  it.each([
    "https://example.com",
    "https://app.example.com:8443",
    "https://my-localhost.com",
    "https://localhosting.com",
    "https://localhost.example.com",
    "https://localhost.example.com:3000",
  ])("should be off by default on %s", (origin) => {
    stubOrigin(origin);
    expect(getDefaultDebugEnabled()).toBe(false);
  });

  it("should use the value stored by the shortcut instead of the default", () => {
    stubOrigin("http://localhost:3000");
    sessionStorage.setItem(debugEnabledSessionStorageKey, "false");
    expect(getDefaultDebugEnabled()).toBe(false);

    stubOrigin("https://example.com");
    sessionStorage.setItem(debugEnabledSessionStorageKey, "true");
    expect(getDefaultDebugEnabled()).toBe(true);
  });

  it("should prefer the option over the stored value and the default", () => {
    stubOrigin("http://localhost:3000");
    expect(getDefaultDebugEnabled(false)).toBe(false);
    sessionStorage.setItem(debugEnabledSessionStorageKey, "true");
    expect(getDefaultDebugEnabled(false)).toBe(false);

    stubOrigin("https://example.com");
    sessionStorage.setItem(debugEnabledSessionStorageKey, "false");
    expect(getDefaultDebugEnabled(true)).toBe(true);
  });
});

describe("without browser storage", () => {
  it("should fall back to the defaults", () => {
    for (const name of ["localStorage", "sessionStorage"] as const)
      vi.spyOn(window, name, "get").mockImplementation(() => {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      });
    vi.stubGlobal("location", { origin: "https://example.com" });
    expect(getDefaultDebugEnabled()).toBe(false);
    expect(getDefaultDebugPanelPosition()).toBe("bottom-right");
  });
});

describe("isDebugShortcut", () => {
  const stubUserAgent = (system: keyof typeof USER_AGENTS): void => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(USER_AGENTS[system]);
  };
  const press = (init: KeyboardEventInit): boolean =>
    isDebugShortcut(new KeyboardEvent("keydown", init));

  const cmd = { key: "F", metaKey: true, altKey: true, shiftKey: true };
  const ctrl = { key: "F", ctrlKey: true, altKey: true, shiftKey: true };

  it.each(["mac", "ipad"] as const)("should match Cmd + Option + Shift + F on %s", (system) => {
    stubUserAgent(system);
    expect(press(cmd)).toBe(true);
    expect(press({ ...cmd, key: "f" })).toBe(true);
    expect(press(ctrl)).toBe(false);
  });

  it.each(["windows", "linux"] as const)("should match Ctrl + Alt + Shift + F on %s", (system) => {
    stubUserAgent(system);
    expect(press(ctrl)).toBe(true);
    expect(press({ ...ctrl, key: "f" })).toBe(true);
    expect(press(cmd)).toBe(false);
  });

  it.each(["Ï", "·", "Dead"])(
    "should match the F key when Option turns it into %s on mac",
    (key) => {
      stubUserAgent("mac");
      expect(press({ ...cmd, key, code: "KeyF" })).toBe(true);
      expect(press({ ...cmd, key, code: "KeyG" })).toBe(false);
    },
  );

  it("should follow the letter and not the position of the key on other layouts", () => {
    stubUserAgent("windows");
    expect(press({ ...ctrl, key: "F", code: "KeyY" })).toBe(true);
    expect(press({ ...ctrl, key: "U", code: "KeyF" })).toBe(false);
  });

  it.each([{ ctrlKey: false }, { altKey: false }, { shiftKey: false }, { key: "g" }])(
    "should not match with %j",
    (change) => {
      stubUserAgent("windows");
      expect(press({ ...ctrl, ...change })).toBe(false);
    },
  );
});
