import { PropsWithChildren, SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DarkModeContext } from "./dark_mode.ts";

const STORAGE_KEY = "darkMode";
const DARK_MODE_QUERY = "(prefers-color-scheme: dark)";

function getSystemPreference() {
  if (typeof window === "undefined" || !window.matchMedia) return false;

  const query = window.matchMedia(DARK_MODE_QUERY);
  return query.media === DARK_MODE_QUERY && query.matches;
}

function getInitialValue() {
  if (typeof window === "undefined") return false;

  try {
    const storedValue = window.localStorage.getItem(STORAGE_KEY);
    if (storedValue !== null) {
      const parsedValue: unknown = JSON.parse(storedValue);
      if (typeof parsedValue === "boolean") return parsedValue;
    }
  } catch {
    // Fall back to the system preference when storage is unavailable or invalid.
  }

  return getSystemPreference();
}

const FADE_MS = 250;

// A theme variable as numbers: HeroUI's colours are "h s% l%"; others are plain
// numbers. Anything else isn't faded.
function parseVariable(value: string) {
  const match = value.trim().match(/^(-?[\d.]+)(?: ([\d.]+)% ([\d.]+)%)?$/);
  return match ? match.slice(1).filter(Boolean).map(Number) : undefined;
}

function mixVariable(from: number[], to: number[], t: number) {
  if (from.length === 1) return String(from[0] + (to[0] - from[0]) * t);
  const hue = ((to[0] - from[0] + 540) % 360) - 180; // the short way round
  return `${from[0] + hue * t} ${from[1] + (to[1] - from[1]) * t}% ${from[2] + (to[2] - from[2]) * t}%`;
}

export function DarkModeProvider({ children }: PropsWithChildren) {
  const [value, setValue] = useState(getInitialValue);
  const fade = useRef({ frame: 0, names: [] as string[] });

  // Every theme change goes through here. It fades the palette, not the page:
  // all colours are CSS variables on <html>, so animating their values from
  // the old theme to the new one fades text, backgrounds and borders together,
  // and the page stays live (blur, clicks). Changing again mid-fade starts from
  // the colours on screen. Fading elements one by one fails in Safari (text
  // restarts its fade every frame and falls behind its background), and the
  // browser's snapshot crossfade loses backdrop blur there and blocks clicks.
  const setTheme = useCallback((next: SetStateAction<boolean>) => {
    const root = document.documentElement;
    const style = getComputedStyle(root);
    const names = [...style].filter((name) => name.startsWith("--"));
    const from = names.map((name) => parseVariable(style.getPropertyValue(name)));

    cancelAnimationFrame(fade.current.frame);
    root.classList.add("theme-fading");
    fade.current.names.forEach((name) => root.style.removeProperty(name));
    flushSync(() => setValue(next));

    const changed = names.flatMap((name, i) => {
      const a = from[i], b = parseVariable(style.getPropertyValue(name));
      return a && b && a.length === b.length && a.join() !== b.join() ? [{ name, a, b }] : [];
    });
    fade.current.names = changed.map(({ name }) => name);

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / FADE_MS, 1);
      const eased = t * t * (3 - 2 * t);
      for (const { name, a, b } of changed) {
        if (t < 1) root.style.setProperty(name, mixVariable(a, b, eased));
        else root.style.removeProperty(name);
      }
      // transitions come back a frame after the last colour change, so nothing
      // starts one for it
      fade.current.frame = requestAnimationFrame(t < 1 ? step : () => root.classList.remove("theme-fading"));
    };
    step(start);
  }, []);

  // a layout effect, so <html> switches inside the flushSync above, and the new
  // colours can be read straight after
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add(value ? "dark" : "light");
    root.classList.remove(value ? "light" : "dark");
  }, [value]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      // The current theme still works when storage is unavailable.
    }
  }, [value]);

  useEffect(() => {
    if (!window.matchMedia) return;

    const query = window.matchMedia(DARK_MODE_QUERY);
    const handleChange = (event: MediaQueryListEvent) => setTheme(event.matches);

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", handleChange);
      return () => query.removeEventListener("change", handleChange);
    }

    query.addListener(handleChange);
    return () => query.removeListener(handleChange);
  }, [setTheme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;

      try {
        const nextValue: unknown = JSON.parse(event.newValue);
        if (typeof nextValue === "boolean") setTheme(nextValue);
      } catch {
        // Ignore invalid values written by other tabs.
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [setTheme]);

  const enable = useCallback(() => setTheme(true), [setTheme]);
  const disable = useCallback(() => setTheme(false), [setTheme]);
  const toggle = useCallback(() => setTheme((current) => !current), [setTheme]);
  const state = useMemo(
    () => ({ value, enable, disable, toggle }),
    [value, enable, disable, toggle],
  );

  return <DarkModeContext.Provider value={state}>{children}</DarkModeContext.Provider>;
}
