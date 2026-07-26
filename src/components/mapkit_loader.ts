import i18n from "i18next";

// Apple language IDs are script-tagged for Chinese (zh-Hans), not region-tagged
export const mapkitLanguage = (lng: string = i18n.resolvedLanguage ?? i18n.language) =>
  lng.startsWith("zh") ? "zh-Hans" : lng.split("-")[0];

let loader: Promise<void> | null = null;

// Replaces mapkit-react's built-in loader (its `load` prop): same script
// bootstrap, plus label language — set at init and kept in sync afterwards.
// MapKit only reads mapkit.language when a map is created, so AppleMap
// instances are keyed by language at their call sites to remount on switch.
export function loadMapkit(token: string): Promise<void> {
  loader ??= new Promise((resolve) => {
    const script = document.createElement("script");
    script.addEventListener("load", () => {
      mapkit.init({
        authorizationCallback: (done) => done(token),
        language: mapkitLanguage(),
      });
      i18n.on("languageChanged", (lng) => {
        mapkit.language = mapkitLanguage(lng);
      });
      resolve();
    }, { once: true });
    script.src = "https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js";
    script.crossOrigin = "anonymous";
    document.head.appendChild(script);
  });
  return loader;
}
