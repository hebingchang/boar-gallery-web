import i18n from "i18next";
import type { Map as MapboxMap } from "mapbox-gl";

export const mapboxStyleUrl = (dark: boolean) =>
  dark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/streets-v12";

const labelField = () => {
  const lng = i18n.resolvedLanguage ?? i18n.language;
  if (lng.startsWith("zh")) return "name_zh-Hans";
  if (lng.startsWith("ja")) return "name_ja";
  return "name_en";
};

const bound = new WeakSet<MapboxMap>();

// Place labels in the UI language, shared by every Mapbox map on the site.
// The first call also binds the map to later language switches for as long as
// it lives, so callers only need to invoke this from their style-data hook.
export function applyLocalizedLabels(map: MapboxMap) {
  map.getStyle()?.layers.forEach((layer) => {
    if (layer.id.endsWith("-label")) {
      map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", labelField()], ["get", "name"]]);
    }
  });
  if (!bound.has(map)) {
    bound.add(map);
    const handler = () => applyLocalizedLabels(map);
    i18n.on("languageChanged", handler);
    map.once("remove", () => i18n.off("languageChanged", handler));
  }
}
