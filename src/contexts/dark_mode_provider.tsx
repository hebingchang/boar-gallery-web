import { PropsWithChildren, SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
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

export function DarkModeProvider({ children }: PropsWithChildren) {
  const [value, setValue] = useState(getInitialValue);

  // Every theme change goes through here: the browser crossfades a snapshot of
  // the page into the new theme (see index.css). Fading each element's own
  // colours instead fails in Safari: text restarts its fade every frame while
  // its parent fades, falls far behind its background, and vanishes.
  const setTheme = useCallback((next: SetStateAction<boolean>) => {
    if (!document.startViewTransition) {
      setValue(next);
      return;
    }
    document.startViewTransition(() => flushSync(() => setValue(next)));
  }, []);

  // a layout effect, so <html> switches inside the flushSync above, before the
  // new snapshot is taken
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
