import type { Map as MapboxMap } from "mapbox-gl";

export const mapboxStyleUrl = (dark: boolean) =>
  dark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/streets-v12";

// Japanese place labels, shared by every Mapbox map on the site.
export function applyJapaneseLabels(map: MapboxMap) {
  map.getStyle()?.layers.forEach((layer) => {
    if (layer.id.endsWith("-label")) {
      map.setLayoutProperty(layer.id, "text-field", ["get", "name_ja"]);
    }
  });
}
