export type ScanVerdict = 'new' | 'repeat' | 'ignore';

/**
 * The camera reports the same barcode many times per second while the product
 * is in view. The gate turns this stream into one event per product.
 *
 *  - `new`:    a different barcode, handle it and call `done()` afterwards
 *  - `repeat`: the last barcode again, after it was out of view for a while
 *  - `ignore`: the same product is still in view, or a scan is being handled
 *
 * It is plain mutable state, not React state: several reports can arrive
 * before the next render.
 */
export function createScanGate(outOfViewMs = 2000) {
  let last: string | null = null;
  let lastSeenAt = 0;
  let busy = false;

  return {
    check(code: string, now = Date.now()): ScanVerdict {
      const same = code === last;
      const stillInView = same && now - lastSeenAt < outOfViewMs;
      if (same) lastSeenAt = now;
      if (busy || stillInView) return 'ignore';

      last = code;
      lastSeenAt = now;
      busy = true;
      return same ? 'repeat' : 'new';
    },
    /** The scan is handled, the next product can be scanned. */
    done(now = Date.now()) {
      busy = false;
      lastSeenAt = now;
    },
    /** Forget the last product, so that it can be scanned again right away. */
    reset() {
      last = null;
      busy = false;
    },
  };
}
