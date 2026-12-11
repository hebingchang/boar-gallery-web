import { useCallback, useSyncExternalStore } from "react";

const lists = new Map<string, MediaQueryList>();

const mediaQueryList = (query: string) => {
  let list = lists.get(query);
  if (!list) {
    list = window.matchMedia(query);
    lists.set(query, list);
  }
  return list;
}

// Read synchronously, so the first render already has the right answer. With
// the result in effect-updated state, every mount rendered as `false` first:
// masonry cards mounted as a <div> and were swapped for a pressable <button>
// one render later, restarting their image load.
const useMediaQuery = (query: string) => {
  const subscribe = useCallback((onChange: () => void) => {
    const list = mediaQueryList(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);

  return useSyncExternalStore(subscribe, () => mediaQueryList(query).matches);
}

export default useMediaQuery;
