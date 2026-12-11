import { useState } from "react";
import { createPositioner, type Positioner } from "masonic";

/**
 * Height of a MasonryImage in a column `columnWidth` wide: it fills the column
 * but never grows past the file's own width, keeping its aspect ratio.
 */
export const masonryImageHeight = (file: { width: number, height: number }, columnWidth: number) =>
  Math.min(columnWidth, file.width) * file.height / file.width;

/**
 * masonic's usePositioner() for a fixed column count, made to survive a change
 * of column width or count.
 *
 * masonic measures each cell once, and a grid re-created for a new width keeps
 * the old heights. Our cells are a thumbnail plus a footer, and the thumbnail
 * scales with the column, so every kept height was wrong: cards overlapped
 * when the columns got narrower or fewer and left holes when they got wider,
 * including those above the viewport.
 *
 * Here the re-created grid gets each cell's height at the new column width:
 * the part that scales, `mediaHeight`, is recomputed, and the rest (the
 * footer) is kept as measured. Every cell, rendered or not, is placed again
 * from the top, so the columns are balanced for the new heights. Pair it with
 * masonic's useResizeObserver() for what this can't predict, such as footer
 * text wrapping differently.
 */
export default function useMasonryPositioner<Item>(
  { width, columnCount, columnGutter }: { width: number, columnCount: number, columnGutter: number },
  items: Item[],
  mediaHeight: (item: Item, columnWidth: number) => number,
): Positioner {
  // the same column width usePositioner() would use
  const columnWidth = Math.floor((width - columnGutter * (columnCount - 1)) / columnCount);
  const [positioner, setPositioner] = useState(() => createPositioner(columnCount, columnWidth, columnGutter));

  if (positioner.columnWidth === columnWidth && positioner.columnCount === columnCount) {
    return positioner;
  }

  const next = createPositioner(columnCount, columnWidth, columnGutter);
  // nothing measured before the container had a width is worth keeping
  if (positioner.columnWidth > 0 && columnWidth > 0) {
    const count = Math.min(positioner.size(), items.length);
    for (let index = 0; index < count; index++) {
      const measured = positioner.get(index);
      if (measured === undefined) break;
      const rest = measured.height - mediaHeight(items[index], positioner.columnWidth);
      // cell heights are whole pixels, so rounding keeps `rest` from drifting
      // over many small resizes
      next.set(index, Math.round(mediaHeight(items[index], columnWidth) + Math.round(rest)));
    }
  }
  // adjusting state while rendering: React re-renders with `next` right away
  setPositioner(next);
  return next;
}
