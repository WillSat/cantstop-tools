import { H_GAP, V_GAP, type MindMapNode } from './mindmap';

export type BranchDirection = 'auto' | 'both' | 'right';

type Size = { width: number; height: number };
export interface LocalPart {
  id: string;
  x: number;
  y: number;
}

export interface SubtreeLayout {
  parts: LocalPart[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  bilateral: boolean;
}

interface Branch extends Size {
  node: MindMapNode;
  children: Branch[];
  gap: number;
  pinned: boolean;
}

interface PageContext {
  aspect: number;
  editingLeft?: ReadonlySet<string>;
  direction: BranchDirection;
  ancestors: Size[];
  // Shared nodes have a dedicated column on the right. Keep their parents
  // on that side so the cross-links don't travel through the centre.
  pinned: Set<string>;
}

const stackHeight = (list: Branch[], gap: number) =>
  list.reduce((height, child) => height + child.height, 0) + Math.max(0, list.length - 1) * gap;

// Compare the scale needed for an ordered split with the usual right-facing
// tree. Use the actual extents of each branch, including multiline labels.
function chooseSides(root: Branch, size: Size, page: PageContext): Set<Branch> {
  const branches = root.children;
  const left = new Set<Branch>();
  if (page.direction === 'right' || branches.length < 2) return left;
  if (page.editingLeft) {
    for (const branch of branches) {
      if (!branch.pinned && page.editingLeft.has(branch.node.id)) left.add(branch);
    }
    return left;
  }
  const half = Math.max(size.width, ...page.ancestors.map((item) => item.width)) / 2;
  const pathHeight = page.ancestors.reduce((h, item) => h + item.height + V_GAP, 0);
  const oneWidth = root.width + (pathHeight ? 2 * half + H_GAP : 0);
  const oneCost = Math.max(oneWidth / page.aspect, root.height);
  let best = Infinity;
  let split = 0;
  let mirror = false;
  const suffixWidths = new Array<number>(branches.length + 1).fill(0);
  let lastPinned = -1;
  let firstPinned = branches.length;
  for (let i = branches.length - 1; i >= 0; i--) {
    suffixWidths[i] = Math.max(suffixWidths[i + 1], branches[i].width);
    if (branches[i].pinned) {
      firstPinned = i;
      lastPinned = Math.max(i, lastPinned);
    }
  }
  let width = 0;
  let height = 0;
  const total = stackHeight(branches, root.gap);
  for (let i = 1; i < branches.length; i++) {
    const branch = branches[i - 1];
    width = Math.max(width, branch.width);
    height += branch.height + (i > 1 ? root.gap : 0);
    if (firstPinned < i && lastPinned >= i) continue;
    const otherHeight = total - height - root.gap;
    const halfHeight = Math.max(height, otherHeight, size.height) / 2;
    const spanY = halfHeight + Math.max(halfHeight, size.height / 2 + pathHeight);
    const spanX = width + suffixWidths[i] + 2 * (half + H_GAP);
    const cost = Math.max(spanY, spanX / page.aspect);
    // Prefer similarly tall sides when several splits fit at the same scale.
    const score = cost + Math.abs(height - otherHeight) * 0.04;
    if (score < best && (page.direction === 'both' || cost < oneCost * 0.93)) {
      best = score;
      split = i;
      mirror = lastPinned >= i;
    }
  }
  if (split) {
    for (const branch of mirror ? branches.slice(0, split) : branches.slice(split))
      left.add(branch);
  }
  return left;
}

/** Measure bottom-up, then place whole branch bands top-down. Each node is
 * visited twice and no sibling can intrude into another branch's connectors. */
export function packMindMapTree(
  root: MindMapNode,
  childrenOf: (node: MindMapNode) => MindMapNode[],
  measure: (node: MindMapNode) => Size,
  page?: PageContext,
): SubtreeLayout {
  const build = (node: MindMapNode): Branch => {
    const size = measure(node);
    const children = childrenOf(node).map(build);
    const gap = children.some((branch) => branch.children.length)
      ? V_GAP + (node === root ? 20 : 10)
      : V_GAP;
    const width = children.length
      ? size.width + H_GAP + Math.max(...children.map((child) => child.width))
      : size.width;
    return {
      node,
      children,
      gap,
      width,
      height: Math.max(size.height, stackHeight(children, gap)),
      pinned: !!page?.pinned.has(node.id) || children.some((child) => child.pinned),
    };
  };
  const tree = build(root);
  const size = measure(root);
  const left = page ? chooseSides(tree, size, page) : new Set<Branch>();
  const bilateral = left.size > 0;
  const layout: SubtreeLayout = {
    parts: [{ id: root.id, x: 0, y: 0 }],
    bilateral,
    minX: -size.width / 2,
    maxX: size.width / 2,
    minY: -size.height / 2,
    maxY: size.height / 2,
  };
  const place = (list: Branch[], gap: number, start: number, center: number, direction: number) => {
    let top = center - stackHeight(list, gap) / 2;
    for (const branch of list) {
      const { width, height } = measure(branch.node);
      const x = start + (direction * width) / 2;
      const y = top + branch.height / 2;
      layout.parts.push({ id: branch.node.id, x, y });
      layout.minX = Math.min(layout.minX, x - width / 2);
      layout.maxX = Math.max(layout.maxX, x + width / 2);
      layout.minY = Math.min(layout.minY, y - height / 2);
      layout.maxY = Math.max(layout.maxY, y + height / 2);
      place(branch.children, branch.gap, start + direction * (width + H_GAP), y, direction);
      top += branch.height + gap;
    }
  };
  const start =
    (bilateral && page
      ? Math.max(size.width, ...page.ancestors.map((item) => item.width))
      : size.width) /
      2 +
    H_GAP;
  place(
    tree.children.filter((child) => !left.has(child)),
    tree.gap,
    start,
    0,
    1,
  );
  if (bilateral) place([...left], tree.gap, -start, 0, -1);
  return layout;
}
