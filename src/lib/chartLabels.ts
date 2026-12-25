import { clamp } from './utils';

export interface PlotBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface LabelAnchor {
  x: number;
  y: number;
  // Include markers and uncertainty intervals in the forbidden area.
  radius: number;
  high: number;
  low: number;
  bar?: PlotBounds;
  inside?: boolean;
  negative?: boolean;
  edge?: -1 | 1;
  previous?: { x: number; y: number };
}
interface Size {
  width: number;
  height: number;
}
interface Position {
  x: number;
  y: number;
}

function intersects(a: PlotBounds, b: PlotBounds) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
function crosses(box: PlotBounds, a: Position, b: Position) {
  if (a.x > b.x) return crosses(box, b, a);
  if (a.x > box.right || b.x < box.left) return false;
  if (a.x === b.x) return Math.min(a.y, b.y) < box.bottom && Math.max(a.y, b.y) > box.top;
  const slope = (b.y - a.y) / (b.x - a.x);
  const start = a.y + Math.max(0, box.left - a.x) * slope;
  const end = b.y + Math.min(0, box.right - b.x) * slope;
  return Math.min(start, end) < box.bottom && Math.max(start, end) > box.top;
}

// Every series in a panel shares one collision map in SVG units, independent of zoom and DPI.
export function placeLabels(
  bounds: PlotBounds,
  anchors: LabelAnchor[],
  sizes: Size[],
  reserved: PlotBounds[] = [],
) {
  const occupied = [...reserved];
  const segments: [Position, Position][] = [];
  for (const point of anchors) {
    const { x, radius, high, low, bar, previous } = point;
    if (bar) occupied.push(bar);
    if (!point.inside)
      occupied.push({
        left: x - radius,
        right: x + radius,
        top: high - radius,
        bottom: low + radius,
      });
    if (previous) segments.push([previous, point]);
  }
  // Use horizontal buckets to limit searches on dense plots.
  const columns = new Map<number, PlotBounds[]>();
  const index = (box: PlotBounds) => {
    for (let i = Math.floor(box.left / 32); i <= Math.floor(box.right / 32); i++) {
      const bucket = columns.get(i) ?? [];
      bucket.push(box);
      columns.set(i, bucket);
    }
  };
  occupied.forEach(index);
  function blocked(box: PlotBounds) {
    for (let i = Math.floor(box.left / 32); i <= Math.floor(box.right / 32); i++) {
      if (columns.get(i)?.some((b) => intersects(b, box))) return true;
    }
    return false;
  }
  // At each outside edge align values in one vertical column. Spread close
  // neighbours around their original y positions while retaining series order.
  const edgePositions = new Map<number, Position>();
  for (const side of [-1, 1] as const) {
    const ids = anchors
      .map((_, i) => i)
      .filter((i) => anchors[i].edge === side)
      .sort((a, b) => anchors[a].y - anchors[b].y);
    if (!ids.length || ids.length > 8) continue;
    const offset = Math.max(...ids.map((i) => anchors[i].radius + sizes[i].width / 2)) + 5;
    const total = ids.reduce((sum, i) => sum + sizes[i].height + 2, 0);
    if (total > bounds.bottom - bounds.top) continue;
    const span = anchors[ids[ids.length - 1]].y - anchors[ids[0]].y;
    const height = total - (sizes[ids[0]].height + sizes[ids[ids.length - 1]].height) / 2 - 2;
    const shift = Math.max(0, (height - span) / 2);
    let cursor = bounds.top;
    let remaining = total;
    for (const i of ids) {
      const a = anchors[i],
        half = sizes[i].height / 2 + 1;
      const cy = clamp(
        a.y - (i === ids[0] ? shift : 0),
        cursor + half,
        bounds.bottom - remaining + half,
      );
      edgePositions.set(i, { x: a.x + side * offset, y: cy });
      cursor = cy + half;
      remaining -= 2 * half;
    }
  }
  return anchors.map((point, i): Position | null => {
    const { x, y, high, low, radius, bar, inside, negative } = point;
    const w = sizes[i].width / 2 + 2,
      h = sizes[i].height / 2 + 1;
    if (inside && bar)
      return bar.right - bar.left >= 2 * w && bar.bottom - bar.top >= 2 * h
        ? { x, y: (bar.bottom + bar.top) / 2 }
        : null;
    if (2 * w > bounds.right - bounds.left) return null;
    const center = clamp(x, bounds.left + w, bounds.right - w);
    const above = high - radius - h - 1,
      below = low + radius + h + 1;
    const candidates = [
      [center, above],
      [center, below],
    ];
    if (negative) candidates.reverse();
    if (!bar) {
      const dx = radius + w + 2;
      for (const offset of [dx, -dx]) {
        candidates.push(
          [x + offset, y],
          [x + offset, above],
          [x + offset, below],
          [x + offset, y - h],
          [x + offset, y + h],
        );
      }
      candidates.push([center, above - h], [center, below + h]);
    }
    const edge = edgePositions.get(i);
    if (edge && Math.abs(edge.y - y) < h * 2) candidates.unshift([edge.x, edge.y]);
    let best: { position: Position; box: PlotBounds; cost: number } | undefined;
    for (const [cx, cy] of candidates) {
      const box = { left: cx - w, right: cx + w, top: cy - h, bottom: cy + h };
      if (
        box.left < bounds.left ||
        box.right > bounds.right ||
        box.top < bounds.top ||
        box.bottom > bounds.bottom ||
        blocked(box)
      )
        continue;
      const cost =
        (edge?.x === cx && edge.y === cy ? 0 : Math.hypot(cx - x, cy - y)) +
        (segments.some(([a, b]) => crosses(box, a, b)) ? 60 : 0);
      if (!best || cost < best.cost) best = { position: { x: cx, y: cy }, box, cost };
    }
    if (!best) return null;
    index(best.box);
    return best.position;
  });
}
