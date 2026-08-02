export interface ClusterBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

const MIN_LONGITUDE = -180;
const MAX_LONGITUDE = 180;
const MIN_LATITUDE = -90;
const MAX_LATITUDE = 90;

const clampLatitude = (latitude: number) =>
  Math.min(MAX_LATITUDE, Math.max(MIN_LATITUDE, latitude));

function wrapLongitude(longitude: number) {
  return ((longitude - MIN_LONGITUDE) % 360 + 360) % 360 + MIN_LONGITUDE;
}

function positiveLongitudeSpan(minLongitude: number, maxLongitude: number) {
  const rawSpan = maxLongitude - minLongitude;
  if (Math.abs(rawSpan) >= 360) return 360;
  return rawSpan < 0 ? rawSpan + 360 : rawSpan;
}

function hasArea(bounds: ClusterBounds) {
  return bounds.west < bounds.east && bounds.south < bounds.north;
}

/**
 * Expands a map viewport, clamps its latitude, and turns its potentially
 * unwrapped/cross-antimeridian longitude range into backend-safe rectangles.
 *
 * `paddingRatio` is the fraction added on each side. For example, 0.25 turns
 * a viewport into a 1.5x prefetch window. A reversed longitude pair denotes a
 * range crossing the antimeridian; a longitude span of at least 360 degrees
 * covers the whole world.
 */
export function normalizeAndSplitClusterBounds(
  bounds: ClusterBounds,
  paddingRatio = 0,
): ClusterBounds[] {
  const rawMinLatitude = Math.min(bounds.south, bounds.north);
  const rawMaxLatitude = Math.max(bounds.south, bounds.north);
  const latitudePadding = (rawMaxLatitude - rawMinLatitude) * paddingRatio;
  const minLatitude = clampLatitude(rawMinLatitude - latitudePadding);
  const maxLatitude = clampLatitude(rawMaxLatitude + latitudePadding);
  if (minLatitude >= maxLatitude) return [];

  const longitudeSpan = positiveLongitudeSpan(bounds.west, bounds.east);
  if (longitudeSpan === 0) return [];

  const longitudePadding = longitudeSpan * paddingRatio;
  const paddedSpan = longitudeSpan + longitudePadding * 2;
  if (paddedSpan >= 360) {
    return [{
      west: MIN_LONGITUDE,
      south: minLatitude,
      east: MAX_LONGITUDE,
      north: maxLatitude,
    }];
  }

  const minLongitude = wrapLongitude(bounds.west - longitudePadding);
  const unwrappedMaxLongitude = minLongitude + paddedSpan;
  if (unwrappedMaxLongitude <= MAX_LONGITUDE) {
    return [{ west: minLongitude, south: minLatitude, east: unwrappedMaxLongitude, north: maxLatitude }];
  }

  return [
    { west: minLongitude, south: minLatitude, east: MAX_LONGITUDE, north: maxLatitude },
    {
      west: MIN_LONGITUDE,
      south: minLatitude,
      east: unwrappedMaxLongitude - 360,
      north: maxLatitude,
    },
  ].filter(hasArea);
}

function subtractCanonicalBounds(subject: ClusterBounds, cover: ClusterBounds): ClusterBounds[] {
  const intersection = {
    west: Math.max(subject.west, cover.west),
    south: Math.max(subject.south, cover.south),
    east: Math.min(subject.east, cover.east),
    north: Math.min(subject.north, cover.north),
  };
  if (!hasArea(intersection)) return [subject];

  // Left/right occupy the subject's full height. Bottom/top only occupy the
  // intersection's width, yielding four disjoint pieces rather than overlaps.
  return [
    {
      west: subject.west,
      south: subject.south,
      east: intersection.west,
      north: subject.north,
    },
    {
      west: intersection.east,
      south: subject.south,
      east: subject.east,
      north: subject.north,
    },
    {
      west: intersection.west,
      south: subject.south,
      east: intersection.east,
      north: intersection.south,
    },
    {
      west: intersection.west,
      south: intersection.north,
      east: intersection.east,
      north: subject.north,
    },
  ].filter(hasArea);
}

/**
 * Returns the positive-area parts of one normalized rectangle that are not
 * covered by any other normalized rectangles.
 */
export function subtractClusterBounds(
  subject: ClusterBounds,
  covers: readonly ClusterBounds[],
): ClusterBounds[] {
  let remaining = [subject];
  for (const cover of covers) {
    remaining = remaining.flatMap((part) => subtractCanonicalBounds(part, cover));
    if (remaining.length === 0) break;
  }
  return remaining;
}
