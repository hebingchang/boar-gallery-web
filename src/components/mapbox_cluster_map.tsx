import { useCallback, useRef } from "react";
import { PhotoClusterItem } from "../models/gallery.ts";
import useDarkMode from "../hooks/useDarkMode.ts";
import MapBox, { MapRef } from "react-map-gl/mapbox";
import mapboxgl from "mapbox-gl";
import { applyLocalizedLabels, mapboxStyleUrl } from "./mapbox_map_style.ts";
import type { ClusterBounds } from "../utils/cluster_bounds.ts";
import {
  ClusterController,
  ClusterMapProps,
  ClusterPoint,
  buildClusterElement,
  buildSingleElement,
  clusterFlightTarget,
  createClusterController,
  easeInOutCubic,
  flightDuration,
  useClusterController,
} from "./cluster_map_core.ts";

function currentViewport(map: mapboxgl.Map): ClusterBounds | null {
  const bounds = map.getBounds();
  if (!bounds) return null;
  return {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  };
}

function createMapboxClusterController(
  map: mapboxgl.Map,
  onPhotoTap: (photo: PhotoClusterItem) => void,
): ClusterController {
  // Mapbox zooms are 512px-tile based: one level below the 256-based zoom the
  // clustering math uses.
  const zoom256 = () => map.getZoom() + 1;

  const flyToCluster = (cluster: ClusterPoint) => {
    const container = map.getContainer();
    const current = zoom256();
    const target = clusterFlightTarget(cluster.members, {
      width: container.clientWidth || 1024,
      height: container.clientHeight || 768,
    }, current);
    if (!target) return;
    // easeTo is natively interrupted by user input, matching the Apple flight.
    map.easeTo({
      center: [target.longitude, target.latitude],
      zoom: target.zoom256 - 1,
      duration: flightDuration(Math.abs(target.zoom256 - current)),
      easing: easeInOutCubic,
    });
  };

  const create = (cluster: ClusterPoint): mapboxgl.Marker => {
    let content: HTMLElement;
    if (cluster.members.length === 1) {
      const photo = cluster.members[0];
      content = buildSingleElement(photo);
      content.addEventListener("click", () => onPhotoTap(photo));
    } else {
      content = buildClusterElement(cluster.members.length, cluster.members[0].thumb_file.url);
      content.addEventListener("click", () => flyToCluster(cluster));
    }
    // Mapbox positions the marker element itself via an inline transform,
    // which the photo-annotation appear/exit animations would override — so
    // the animated element goes inside a plain wrapper.
    const wrapper = document.createElement("div");
    wrapper.appendChild(content);
    return new mapboxgl.Marker({ element: wrapper }).setLngLat([cluster.longitude, cluster.latitude]);
  };

  return createClusterController<mapboxgl.Marker>({
    zoom256,
    view: () => {
      const bounds = map.getBounds();
      if (!bounds) return null;
      // getEast() keeps growing past 180 across the antimeridian, matching
      // the core's unwrapped-window cull math.
      const west = bounds.getWest(), east = bounds.getEast();
      const north = bounds.getNorth(), south = bounds.getSouth();
      return {
        centerLng: (west + east) / 2,
        centerLat: (north + south) / 2,
        halfLng: (east - west) / 2,
        halfLat: (north - south) / 2,
      };
    },
    create,
    add: (markers) => markers.forEach((marker) => marker.addTo(map)),
    remove: (marker) => marker.remove(),
    element: (marker) => marker.getElement().firstElementChild as HTMLElement | null,
  });
}

export default function MapboxClusterMap({
  token,
  country,
  items,
  onPhotoTap,
  onViewportChangeStart,
  onViewportChange,
}: ClusterMapProps) {
  const darkmode = useDarkMode()
  const mapRef = useRef<MapRef>(null)
  const { attach, tap, regionChangeStart, regionChangeEnd } = useClusterController(items, onPhotoTap)

  const reportViewport = useCallback(() => {
    const map = mapRef.current?.getMap()
    const viewport = map ? currentViewport(map) : null
    if (viewport) onViewportChange(viewport)
  }, [onViewportChange])

  const handleLoad = useCallback(() => {
    const map = mapRef.current?.getMap()
    if (map) attach(createMapboxClusterController(map, tap))
  }, [attach, tap])

  const handleMoveStart = useCallback(() => {
    onViewportChangeStart()
    regionChangeStart()
  }, [onViewportChangeStart, regionChangeStart])

  const handleMoveEnd = useCallback(() => {
    regionChangeEnd()
    reportViewport()
  }, [regionChangeEnd, reportViewport])

  const handleStyleData = useCallback(() => {
    const map = mapRef.current?.getMap()
    if (map) applyLocalizedLabels(map)
  }, [])

  return <MapBox
    mapboxAccessToken={token}
    initialViewState={{
      bounds: country.extent,
      fitBoundsOptions: { padding: 40 },
    }}
    style={{ width: '100%', height: '100%' }}
    mapStyle={mapboxStyleUrl(darkmode.value)}
    ref={mapRef}
    onLoad={handleLoad}
    onMoveStart={handleMoveStart}
    onMoveEnd={handleMoveEnd}
    onStyleData={handleStyleData}
  />
}
