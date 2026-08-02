import { useCallback, useEffect, useRef } from "react";
import { PhotoClusterItem } from "../models/gallery.ts";
import useDarkMode from "../hooks/useDarkMode.ts";
import { Map as AppleMap, ColorScheme, MapType, type CoordinateRegion } from "mapkit-react";
import { loadMapkit } from "./mapkit_loader.ts";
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
  mercatorToLat,
  mercatorToLng,
  mercatorX,
  mercatorY,
  useClusterController,
} from "./cluster_map_core.ts";

function viewportFromRegion(region: CoordinateRegion): ClusterBounds {
  return {
    west: region.centerLongitude - region.longitudeDelta / 2,
    south: region.centerLatitude - region.latitudeDelta / 2,
    east: region.centerLongitude + region.longitudeDelta / 2,
    north: region.centerLatitude + region.latitudeDelta / 2,
  };
}

/*
 * setRegionAnimated has a fixed, fairly brisk duration — this animator gives
 * us an immediate start and a chosen pace: center interpolated in Mercator
 * space, spans in log space.
 */
function createRegionAnimator(map: mapkit.Map) {
  let frame: number | undefined;

  const cancel = () => {
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  };

  const animateTo = (target: mapkit.CoordinateRegion) => {
    cancel();
    const start = map.region;
    const from = {
      x: mercatorX(start.center.longitude),
      y: mercatorY(start.center.latitude),
      lat: Math.log(start.span.latitudeDelta),
      lng: Math.log(start.span.longitudeDelta),
    };
    const to = {
      x: mercatorX(target.center.longitude),
      y: mercatorY(target.center.latitude),
      lat: Math.log(target.span.latitudeDelta),
      lng: Math.log(target.span.longitudeDelta),
    };
    const duration = flightDuration(Math.abs(to.lat - from.lat) / Math.LN2);
    let startTime: number | undefined;

    const step = (now: number) => {
      if (startTime === undefined) startTime = now;
      const t = Math.min((now - startTime) / duration, 1);
      const e = easeInOutCubic(t);
      const lerp = (a: number, b: number) => a + (b - a) * e;
      map.region = new mapkit.CoordinateRegion(
        new mapkit.Coordinate(mercatorToLat(lerp(from.y, to.y)), mercatorToLng(lerp(from.x, to.x))),
        new mapkit.CoordinateSpan(Math.exp(lerp(from.lat, to.lat)), Math.exp(lerp(from.lng, to.lng))),
      );
      frame = t < 1 ? requestAnimationFrame(step) : undefined;
    };
    frame = requestAnimationFrame(step);
  };

  return { animateTo, cancel };
}

function createAppleClusterController(
  map: mapkit.Map,
  onPhotoTap: (photo: PhotoClusterItem) => void,
): ClusterController {
  const animator = createRegionAnimator(map);
  // Any direct interaction takes the camera back from a running flight.
  const cancelFlight = () => animator.cancel();
  map.element.addEventListener("pointerdown", cancelFlight);
  map.element.addEventListener("wheel", cancelFlight, { passive: true });

  const viewport = () => ({
    width: map.element.clientWidth || 1024,
    height: map.element.clientHeight || 768,
  });
  const zoom256 = () =>
    Math.log2((viewport().width * 360) / (map.region.span.longitudeDelta * 256));

  const flyToCluster = (cluster: ClusterPoint) => {
    const { width, height } = viewport();
    const target = clusterFlightTarget(cluster.members, { width, height }, zoom256());
    if (!target) return;
    const lngDelta = (width * 360) / (256 * Math.pow(2, target.zoom256));
    const latDelta = lngDelta * Math.cos((target.latitude * Math.PI) / 180) * (height / width);
    animator.animateTo(new mapkit.CoordinateRegion(
      new mapkit.Coordinate(target.latitude, target.longitude),
      new mapkit.CoordinateSpan(latDelta, lngDelta),
    ));
  };

  // Deselect after handling so the same annotation can fire select again
  // (deferred — mutating selection inside the event handler is unreliable).
  const onSelect = (annotation: mapkit.Annotation, handle: () => void) => {
    annotation.addEventListener("select", () => {
      handle();
      setTimeout(() => {
        if (map.selectedAnnotation === annotation) map.selectedAnnotation = null;
      }, 0);
    });
  };

  const create = (cluster: ClusterPoint): mapkit.Annotation => {
    const coordinate = new mapkit.Coordinate(cluster.latitude, cluster.longitude);
    if (cluster.members.length === 1) {
      const photo = cluster.members[0];
      const annotation = new mapkit.Annotation(coordinate, () => buildSingleElement(photo), {
        accessibilityLabel: `Photo ${photo.id}`,
      });
      onSelect(annotation, () => onPhotoTap(photo));
      return annotation;
    }
    const annotation = new mapkit.Annotation(
      coordinate,
      () => buildClusterElement(cluster.members.length, cluster.members[0].thumb_file.url),
      { accessibilityLabel: `${cluster.members.length} photos` },
    );
    onSelect(annotation, () => flyToCluster(cluster));
    return annotation;
  };

  return createClusterController<mapkit.Annotation>({
    zoom256,
    view: () => ({
      centerLng: map.region.center.longitude,
      centerLat: map.region.center.latitude,
      halfLng: map.region.span.longitudeDelta / 2,
      halfLat: map.region.span.latitudeDelta / 2,
    }),
    create,
    add: (annotations) => map.addAnnotations(annotations),
    remove: (annotation) => map.removeAnnotation(annotation),
    element: (annotation) => annotation.element as HTMLElement | null,
    onDispose: () => {
      animator.cancel();
      map.element.removeEventListener("pointerdown", cancelFlight);
      map.element.removeEventListener("wheel", cancelFlight);
    },
  });
}

export default function AppleClusterMap({
  token,
  country,
  items,
  onPhotoTap,
  onViewportChangeStart,
  onViewportChange,
}: ClusterMapProps) {
  const darkmode = useDarkMode()
  const appleRef = useRef<mapkit.Map | null>(null)
  const { attach, tap, regionChangeStart, regionChangeEnd } = useClusterController(items, onPhotoTap)

  // Installed via callback ref so the controller exists in the same commit
  // that creates the map.
  const handleMapRef = useCallback((map: mapkit.Map | null) => {
    if (!map) return
    appleRef.current = map
    attach(createAppleClusterController(map, tap))
  }, [attach, tap])

  const handleRegionChangeStart = useCallback(() => {
    onViewportChangeStart()
    regionChangeStart()
  }, [onViewportChangeStart, regionChangeStart])

  const handleRegionChangeEnd = useCallback((region: CoordinateRegion) => {
    regionChangeEnd()
    onViewportChange(viewportFromRegion(region))
  }, [onViewportChange, regionChangeEnd])

  useEffect(() => () => {
    // mapkit-react's unmount cleanup closes over its first render's null map
    // and never calls destroy(), leaking the whole map per visit; release it.
    appleRef.current?.destroy()
    appleRef.current = null
  }, [])

  return <AppleMap
    token={token}
    load={loadMapkit}
    allowWheelToZoom
    ref={handleMapRef}
    onRegionChangeStart={handleRegionChangeStart}
    onRegionChangeEnd={handleRegionChangeEnd}
    colorScheme={darkmode.value ? ColorScheme.Dark : ColorScheme.Light}
    mapType={MapType.MutedStandard}
    showsZoomControl
    initialRegion={{
      centerLatitude: (country.extent[3] + country.extent[1]) / 2,
      centerLongitude: (country.extent[2] + country.extent[0]) / 2,
      latitudeDelta: country.extent[3] - country.extent[1],
      longitudeDelta: country.extent[2] - country.extent[0],
    }}
  />
}
