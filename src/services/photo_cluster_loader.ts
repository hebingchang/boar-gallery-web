import type { PhotoClusterItem } from "../models/gallery.ts";
import {
  type ClusterBounds,
  normalizeAndSplitClusterBounds,
  subtractClusterBounds,
} from "../utils/cluster_bounds.ts";

type PhotoClusterRequest = (
  bounds: ClusterBounds,
  signal: AbortSignal,
) => Promise<PhotoClusterItem[]>;

interface PhotoClusterLoaderOptions {
  request: PhotoClusterRequest;
  onItems: (items: PhotoClusterItem[]) => void;
  paddingRatio: number;
}

interface PendingRequest {
  bounds: ClusterBounds;
  controller: AbortController;
}

/**
 * Incrementally loads photo clusters for map viewports. Successful rectangles
 * (including empty responses) are cached, in-flight rectangles suppress
 * duplicate work, and photo snapshots are an id-deduplicated union of every
 * successful response.
 */
export class PhotoClusterLoader {
  private readonly request: PhotoClusterRequest;
  private readonly onItems: (items: PhotoClusterItem[]) => void;
  private readonly paddingRatio: number;
  private readonly itemsById = new Map<number, PhotoClusterItem>();
  private readonly loaded: ClusterBounds[] = [];
  private readonly pending = new Map<number, PendingRequest>();
  private nextRequestId = 1;
  private disposed = false;

  constructor({ request, onItems, paddingRatio }: PhotoClusterLoaderOptions) {
    this.request = request;
    this.onItems = onItems;
    this.paddingRatio = paddingRatio;
  }

  load(bounds: ClusterBounds): Promise<void> {
    if (this.disposed) return Promise.resolve();

    const targets = normalizeAndSplitClusterBounds(bounds, this.paddingRatio);
    if (targets.length === 0) return Promise.resolve();

    const coverage = [
      ...this.loaded,
      ...[...this.pending.values()].map((entry) => entry.bounds),
    ];
    const missing = targets.flatMap((target) => subtractClusterBounds(target, coverage));
    return Promise.all(missing.map((missingBounds) => this.startRequest(missingBounds)))
      .then(() => undefined);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.pending.values()) entry.controller.abort();
    this.pending.clear();
  }

  private startRequest(bounds: ClusterBounds) {
    const requestId = this.nextRequestId++;
    const controller = new AbortController();
    this.pending.set(requestId, { bounds, controller });

    return Promise.resolve()
      .then(() => this.request(bounds, controller.signal))
      .then((items) => {
        if (this.disposed) return;

        // Cache the queried area even when the response is empty. Otherwise an
        // empty viewport would be fetched again after every small movement.
        this.loaded.push(bounds);

        let changed = false;
        for (const item of items) {
          if (this.itemsById.has(item.id)) continue;
          this.itemsById.set(item.id, item);
          changed = true;
        }
        if (!changed) return;

        // Completion order must not affect the clustering seed order.
        const snapshot = [...this.itemsById.values()].sort((a, b) => a.id - b.id);
        this.onItems(snapshot);
      })
      .finally(() => {
        this.pending.delete(requestId);
      });
  }
}
