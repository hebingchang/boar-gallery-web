import { useState } from "react";
import { Image } from "@heroui/react";

// thumbnails that have finished loading once during this visit
const loadedThumbs = new Set<string>();

/**
 * A masonry card's thumbnail.
 *
 * masonic keeps only the cards near the viewport mounted, so scrolling back
 * remounts cards that were already shown. HeroUI's Image starts every mount
 * hidden behind its skeleton and fades in only after a fresh load event, even
 * for a cached file; cards re-entering under the translucent navbar then
 * flashed, which read as the navbar flickering. Only the first load fades in.
 */
export default function MasonryImage({ src, width, height }: { src: string, width: number, height: number }) {
  // fixed per mount: swapping element types mid-life would remount the <img>
  const [seen] = useState(() => loadedThumbs.has(src));

  if (seen) {
    // same box as HeroUI's Image below (its wrapper caps the width the same way)
    return <div className="relative rounded-large" style={{ maxWidth: width }}>
      <img
        className="relative z-10 rounded-large object-cover pointer-events-none"
        draggable={false}
        src={src}
        width={width}
        height={height}
        style={{ height: 'auto' }}
        alt=""
      />
    </div>
  }

  return <Image
    className="object-cover"
    draggable={false}
    classNames={{
      img: 'pointer-events-none',
      blurredImg: 'pointer-events-none'
    }}
    src={src}
    width={width}
    height={height}
    style={{ height: 'auto' }}
    onLoad={() => loadedThumbs.add(src)}
  />
}
