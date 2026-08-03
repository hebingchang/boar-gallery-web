import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useLocation, useSearchParams } from "react-router-dom";
import MapViewSwitcher, { MapView } from "../components/map_view_switcher.tsx";
import RegionsMap from "./map_openlayers.tsx";
import PhotosMap from "./cluster.tsx";
import { useTranslation } from "react-i18next";
import usePageMetadata from "../hooks/usePageMetadata.ts";

// /map hosts two views of the same map — the regions choropleth (OpenLayers)
// and the photo clusters (MapKit/Mapbox) — toggled by ?view=photos. Query
// params never enter AnimatedOutlet's page key, so toggling stays inside this
// shell: the views cross-fade here while the floating switcher, mounted
// outside them, visibly stays put. ?country= belongs to the views: each reads
// it on mount and the regions view keeps it mirrored whenever it rests on
// /map, so the country survives the toggle in either direction.
export default function MapShell() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const isMapRoot = pathname === "/map";
  usePageMetadata(t("sidebar.map"), t("meta.map.description"), isMapRoot);
  // the prefecture photo list is a nested route riding on the regions view;
  // forcing that view while it is open keeps a hand-written
  // /map/prefecture/…?view=photos from stranding the list over the wrong map
  const overlayActive = !isMapRoot;
  const view: MapView = !overlayActive && searchParams.get("view") === "photos" ? "photos" : "regions";

  return <>
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={view}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: reduceMotion ? 0 : 0.2, ease: "easeOut" } }}
        exit={{ opacity: 0, pointerEvents: "none", transition: { duration: reduceMotion ? 0 : 0.15, ease: "easeIn" } }}
      >
        {view === "photos" ? <PhotosMap/> : <RegionsMap/>}
      </motion.div>
    </AnimatePresence>
    <MapViewSwitcher view={view} isHidden={overlayActive}/>
  </>;
}
