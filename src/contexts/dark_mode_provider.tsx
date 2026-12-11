import { PropsWithChildren, SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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

// How long a theme change fades for; the `theme-changing` rule in index.css
// uses the same duration.
const THEME_FADE_MS = 300;

export function DarkModeProvider({ children }: PropsWithChildren) {
  const [value, setValue] = useState(getInitialValue);
  const fadeEnd = useRef<number | undefined>(undefined);

  // Every theme change goes through here. While <html> has `theme-changing`,
  // index.css gives every element the same colour transition, so the page
  // fades as one. On their own, HeroUI animates some backgrounds (pressable
  // cards, buttons) but not the text on them, so masonry cards stayed light
  // under titles that had already turned light, and the titles vanished.
  // Changing again mid-fade just turns back from the current colours.
  const setTheme = useCallback((next: SetStateAction<boolean>) => {
    const root = document.documentElement;
    root.classList.add("theme-changing");
    window.clearTimeout(fadeEnd.current);
    fadeEnd.current = window.setTimeout(() => root.classList.remove("theme-changing"), THEME_FADE_MS + 50);
    setValue(next);
  }, []);

  // a layout effect, so <html> switches in the same frame as <main>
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
