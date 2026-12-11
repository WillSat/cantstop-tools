import {
  H_GAP,
  MINDMAP_THEMES,
  V_GAP,
  descendantCounts,
  measureNodeMetrics,
  measureNodeWidth,
  type MindMapEdge,
  type MindMapLayout,
  type MindMapNode,
  type PositionedNode,
} from './mindmap';

/** Roots at or above this size use the paged/drill-down exploration mode. */
export const MINDMAP_LARGE_TREE_THRESHOLD = 100;

/** Fixed hue used by tree-wide shared nodes and their edges. */
export const MINDMAP_SHARED_HUE = 268;

const SHARED_LANE_GAP = H_GAP * 1.7;
const SHARED_LANE_ROW_GAP = V_GAP * 2;
const PATH_COLUMN_GAP = H_GAP * 0.9;
const PATH_ROW_GAP = V_GAP;

export type MindMapSharedKind = 'branch' | 'tree';

export interface MindMapSharedInfo {
  id: string;
  parentIds: string[];
  kind: MindMapSharedKind;
  /** For branch-shared nodes: the common first-level node under the root. */
  firstLevelId: string | null;
  /** First-level same-tree shared node that makes this a secondary shared node. */
  secondaryOf: string | null;
  /** Secondary shared ancestor that makes this a tertiary shared node. */
  tertiaryOf: string | null;
}

export interface MindMapPageOptions {
  rootId: string;
  /** Entered node IDs, from the root page outwards. The last one is focused. */
  path?: string[];
  fontFamily?: string;
  editingId?: string | null;
}

export interface MindMapPageLayout extends MindMapLayout {
  rootId: string;
  focusId: string;
  /** Full primary chain from root to focused node, inclusive. */
  focusPath: string[];
  /** Ancestors displayed as the dashed lineage, excluding the focus. */
  ancestorIds: string[];
  large: boolean;
  entryIds: string[];
  branchSharedIds: string[];
  treeSharedIds: string[];
}

interface Metric {
  width: number;
  height: number;
  multiline: boolean;
  compact: boolean;
  depth: number;
  theme: number;
  hue: number;
}

interface LocalPart {
  id: string;
  x: number;
  y: number;
}

interface SubtreeLayout {
  parts: LocalPart[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface SecondaryBlockSpec {
  owner: MindMapNode;
  info: MindMapSharedInfo;
  layout: SubtreeLayout;
}

interface TreeBlock {
  owner: MindMapNode;
  info: MindMapSharedInfo;
  layout: SubtreeLayout;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function childMap(nodes: MindMapNode[]): Map<string | null, MindMapNode[]> {
  const map = new Map<string | null, MindMapNode[]>();
  for (const node of nodes) {
    const list = map.get(node.parentId) ?? [];
    list.push(node);
    map.set(node.parentId, list);
  }
  return map;
}

function themeIndex(value: number | undefined): number {
  return Math.max(0, Math.min(MINDMAP_THEMES.length - 1, value ?? 0));
}

function themeBaseHue(value: number | undefined): number {
  return MINDMAP_THEMES[themeIndex(value)]?.hue ?? 201;
}

/** Alternate the two nearby hues used by sibling first-level branches. */
const FIRST_LEVEL_HUE_OFFSET = 7;

function normalizeHue(hue: number): number {
  return ((hue % 360) + 360) % 360;
}

/**
 * Classify every shared node. A branch-shared node is one whose parent chains
 * all pass through the same first-level node under the root. Everything else is
 * a tree-wide shared node; tree-wide nodes are further distinguished by
 * whether their parents come from different roots.
 */
export function classifyMindMapSharedNodes(
  nodes: MindMapNode[],
): Map<string, MindMapSharedInfo> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const result = new Map<string, MindMapSharedInfo>();
  for (const node of nodes) {
    const extras = node.extraParentIds ?? [];
    if (extras.length === 0) continue;
    const parentIds: string[] = [
      ...(node.parentId ? [node.parentId] : []),
      ...extras,
    ].filter((id) => byId.has(id));
    if (parentIds.length < 2) continue;
    const parents = parentIds.map((id) => byId.get(id)!);
    // Follow every parent chain up to the root. A branch-shared node is one
    // whose parent chains all pass through the same first-level node (the node
    // directly attached to the root). Otherwise it is a tree-wide shared node.
    const firstLevelIds = parents.map((parent) => {
      const chain = primaryChain(byId, parent.id);
      return chain.length > 1 ? chain[1] : null;
    });
    const branch =
      firstLevelIds.every((id): id is string => Boolean(id)) &&
      new Set(firstLevelIds).size === 1;
    const kind: MindMapSharedKind = branch ? 'branch' : 'tree';
    result.set(node.id, {
      id: node.id,
      parentIds,
      kind,
      firstLevelId: branch ? firstLevelIds[0] : null,
      secondaryOf: null,
      tertiaryOf: null,
    });
  }

  const depthOf = (id: string): number => Math.max(0, primaryChain(byId, id).length - 1);
  const ordered = [...result.values()].sort(
    (a, b) => depthOf(a.id) - depthOf(b.id),
  );
  const resolved = new Set<string>();
  const resolveTier = (info: MindMapSharedInfo, visiting: Set<string>): void => {
    if (resolved.has(info.id)) return;
    if (visiting.has(info.id)) return;
    visiting.add(info.id);
    const ancestorIds = new Set<string>();
    const stack = [...info.parentIds];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === info.id || ancestorIds.has(id)) continue;
      ancestorIds.add(id);
      const node = byId.get(id);
      if (!node) continue;
      if (node.parentId) stack.push(node.parentId);
      for (const extraParentId of node.extraParentIds ?? []) {
        stack.push(extraParentId);
      }
    }
    const ancestorInfos = [...ancestorIds]
      .map((id) => result.get(id))
      .filter((entry): entry is MindMapSharedInfo => entry !== undefined);
    for (const ancestor of ancestorInfos) {
      resolveTier(ancestor, visiting);
    }
    const secondaryAncestors = ancestorInfos
      .filter((ancestor) => ancestor.secondaryOf !== null)
      .sort((a, b) => depthOf(b.id) - depthOf(a.id));
    if (secondaryAncestors[0]) {
      info.tertiaryOf = secondaryAncestors[0].id;
      info.secondaryOf = null;
    } else {
      const eligible = ancestorInfos
        .filter(
          (ancestor) =>
            ancestor.kind === 'tree' &&
            byId.get(ancestor.id)?.rootId === byId.get(info.id)?.rootId,
        )
        .sort((a, b) => depthOf(b.id) - depthOf(a.id));
      if (eligible[0]) info.secondaryOf = eligible[0].id;
    }
    resolved.add(info.id);
    visiting.delete(info.id);
  };
  for (const info of ordered) resolveTier(info, new Set());
  return result;
}

function primaryChain(
  byId: Map<string, MindMapNode>,
  id: string | null | undefined,
): string[] {
  const chain: string[] = [];
  const seen = new Set<string>();
  let current = id ? byId.get(id) : undefined;
  while (current && !seen.has(current.id)) {
    chain.push(current.id);
    seen.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain.reverse();
}

function descendantsOfNode(
  children: Map<string | null, MindMapNode[]>,
  root: MindMapNode,
): Set<string> {
  const result = new Set<string>();
  const stack = [root.id];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const child of children.get(id) ?? []) {
      if (result.has(child.id)) continue;
      result.add(child.id);
      stack.push(child.id);
    }
  }
  return result;
}

function normalDescendantsOfNode(
  children: Map<string | null, MindMapNode[]>,
  root: MindMapNode,
  sharedIds: Set<string>,
): Set<string> {
  const result = new Set<string>();
  const stack = [root.id];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const child of children.get(id) ?? []) {
      if (sharedIds.has(child.id) || result.has(child.id)) continue;
      result.add(child.id);
      stack.push(child.id);
    }
  }
  return result;
}

export function layoutMindMapPage(
  nodes: MindMapNode[],
  options: MindMapPageOptions,
): MindMapPageLayout {
  const children = childMap(nodes);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const roots = nodes.filter((node) => node.parentId === null);
  const rootsById = new Map(roots.map((node) => [node.id, node]));

  if (roots.length === 0) {
    return {
      nodes: [],
      edges: [],
      bounds: { minX: -200, minY: -120, maxX: 200, maxY: 120 },
      rootId: options.rootId,
      focusId: options.rootId,
      focusPath: [],
      ancestorIds: [],
      large: false,
      entryIds: [],
      branchSharedIds: [],
      treeSharedIds: [],
    };
  }

  const root = rootsById.get(options.rootId) ?? roots[0];
  const counts = descendantCounts(nodes);
  const large = (counts.get(root.id) ?? 0) >= MINDMAP_LARGE_TREE_THRESHOLD;

  const requestedFocus = options.path?.[options.path.length - 1] ?? null;
  let focusPath = [root.id];
  if (large && requestedFocus) {
    const chain = primaryChain(byId, requestedFocus);
    if (chain[0] === root.id && chain.length > 1) focusPath = chain;
  }
  const focus = byId.get(focusPath[focusPath.length - 1]) ?? root;
  const ancestorIds = focusPath.slice(0, -1);

  const sharedInfos = classifyMindMapSharedNodes(nodes);
  const sharedIds = new Set(sharedInfos.keys());
  const branchSubtreeIds = new Set<string>();
  for (const info of sharedInfos.values()) {
    if (info.kind !== 'branch' || info.secondaryOf) continue;
    const node = byId.get(info.id);
    if (!node) continue;
    branchSubtreeIds.add(node.id);
    for (const id of descendantsOfNode(children, node)) branchSubtreeIds.add(id);
  }
  const secondarySubtreeIds = new Set<string>();
  for (const info of sharedInfos.values()) {
    if (!info.secondaryOf) continue;
    const node = byId.get(info.id);
    if (!node) continue;
    secondarySubtreeIds.add(node.id);
    for (const id of descendantsOfNode(children, node)) secondarySubtreeIds.add(id);
  }
  const tertiarySubtreeIds = new Set<string>();
  for (const info of sharedInfos.values()) {
    if (!info.tertiaryOf) continue;
    const node = byId.get(info.id);
    if (!node) continue;
    tertiarySubtreeIds.add(node.id);
    for (const id of descendantsOfNode(children, node)) tertiarySubtreeIds.add(id);
  }

  const depthById = new Map<string, number>();
  const depthQueue: Array<{ node: MindMapNode; depth: number }> = roots.map(
    (node) => ({ node, depth: 0 }),
  );
  for (let cursor = 0; cursor < depthQueue.length; cursor += 1) {
    const { node, depth } = depthQueue[cursor];
    if (depthById.has(node.id)) continue;
    depthById.set(node.id, depth);
    for (const child of children.get(node.id) ?? []) {
      if (!depthById.has(child.id)) depthQueue.push({ node: child, depth: depth + 1 });
    }
  }

  const normalChildrenOf = (node: MindMapNode): MindMapNode[] =>
    (children.get(node.id) ?? []).filter((child) => !sharedIds.has(child.id));

  // Visible normal nodes for this subpage. Small roots show the whole subtree.
  // Large roots show the root/focus frontier and follow single-child chains,
  // leaving multi-child nodes as entry points into a deeper subpage.
  const visibleNormal = new Set<string>([focus.id]);
  const entryIds = new Set<string>();
  if (large && focus.id === root.id) {
    const expandSingleChain = (start: MindMapNode): void => {
      let current = start;
      while (true) {
        const kids = normalChildrenOf(current);
        if (kids.length === 1) {
          current = kids[0];
          visibleNormal.add(current.id);
          continue;
        }
        if (kids.length >= 2) entryIds.add(current.id);
        break;
      }
    };
    for (const child of normalChildrenOf(focus)) {
      visibleNormal.add(child.id);
      expandSingleChain(child);
    }
  } else {
    // Small roots and the one allowed focused subpage show the whole subtree;
    // there is no deeper page nesting.
    const stack = [focus];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const child of normalChildrenOf(current)) {
        if (visibleNormal.has(child.id)) continue;
        visibleNormal.add(child.id);
        stack.push(child);
      }
    }
  }
  // The focused node is always open; never turn its own button into an entry.
  entryIds.delete(focus.id);

  const themeByRoot = new Map<string, number>();
  const hueById = new Map<string, number>();
  for (const node of roots) themeByRoot.set(node.id, themeIndex(node.theme));
  const assignBranchHue = (node: MindMapNode, hue: number): void => {
    if (hueById.has(node.id)) return;
    hueById.set(node.id, hue);
    for (const child of children.get(node.id) ?? []) {
      assignBranchHue(child, hue);
    }
  };
  for (const root of roots) {
    const baseHue = themeBaseHue(root.theme);
    hueById.set(root.id, baseHue);
    const firstLevelNodes = children.get(root.id) ?? [];
    firstLevelNodes.forEach((child, index) => {
      const offset = index % 2 === 0 ? -FIRST_LEVEL_HUE_OFFSET : FIRST_LEVEL_HUE_OFFSET;
      assignBranchHue(child, normalizeHue(baseHue + offset));
    });
  }
  const metricCache = new Map<string, Metric>();
  const metricOf = (node: MindMapNode): Metric => {
    const cached = metricCache.get(node.id);
    if (cached) return cached;
    const depth = depthById.get(node.id) ?? (node.parentId === null ? 0 : 1);
    const size = measureNodeMetrics(
      node,
      depth,
      options.fontFamily,
      node.id === options.editingId,
    );
    const metric: Metric = {
      width: measureNodeWidth(node, depth, options.fontFamily),
      height: size.height,
      multiline: size.multiline,
      compact: size.compact,
      depth,
      theme: themeByRoot.get(node.rootId) ?? 0,
      hue: hueById.get(node.id) ?? themeBaseHue(node.theme ?? themeByRoot.get(node.rootId)),
    };
    metricCache.set(node.id, metric);
    return metric;
  };

  const sharedDepth = (node: MindMapNode): number => depthById.get(node.id) ?? 0;

  // Deterministic rectangle-contour tree packing. It is used both for the
  // page's normal tree and for every shared subtree block.
  const packSubtree = (
    node: MindMapNode,
    include: (node: MindMapNode) => boolean,
  ): SubtreeLayout => {
    const metric = metricOf(node);
    const parts: LocalPart[] = [{ id: node.id, x: 0, y: 0 }];
    const placed: LocalPart[] = [];
    const childXOffsetBase = metric.width / 2 + H_GAP;
    for (const child of children.get(node.id) ?? []) {
      if (!include(child)) continue;
      const childMetric = metricOf(child);
      const childLayout = packSubtree(child, include);
      const childX = childXOffsetBase + childMetric.width / 2;
      const candidate = childLayout.parts.map((part) => ({
        ...part,
        x: part.x + childX,
      }));
      let shift = 0;
      for (const part of candidate) {
        const partMetric = metricOf(byId.get(part.id)!);
        const newTop = part.y - partMetric.height / 2;
        const newLeft = part.x - partMetric.width / 2;
        const newRight = part.x + partMetric.width / 2;
        for (const other of placed) {
          const otherMetric = metricOf(byId.get(other.id)!);
          const otherLeft = other.x - otherMetric.width / 2;
          const otherRight = other.x + otherMetric.width / 2;
          if (newLeft >= otherRight || newRight <= otherLeft) continue;
          const required = other.y + otherMetric.height / 2 + V_GAP - newTop;
          if (required > shift) shift = required;
        }
      }
      for (const part of candidate) {
        part.y += shift;
        placed.push(part);
        parts.push(part);
      }
    }
    if (placed.length > 0) {
      let top = Infinity;
      let bottom = -Infinity;
      for (const part of placed) {
        const partMetric = metricOf(byId.get(part.id)!);
        top = Math.min(top, part.y - partMetric.height / 2);
        bottom = Math.max(bottom, part.y + partMetric.height / 2);
      }
      const centre = (top + bottom) / 2;
      for (const part of placed) part.y -= centre;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const part of parts) {
      const partMetric = metricOf(byId.get(part.id)!);
      minX = Math.min(minX, part.x - partMetric.width / 2);
      maxX = Math.max(maxX, part.x + partMetric.width / 2);
      minY = Math.min(minY, part.y - partMetric.height / 2);
      maxY = Math.max(maxY, part.y + partMetric.height / 2);
    }
    return { parts, minX, maxX, minY, maxY };
  };

  const pageParts = new Map<string, PositionedNode>();
  const edges: MindMapEdge[] = [];
  const edgeKeys = new Set<string>();

  const addPart = (
    part: LocalPart,
    offsetX: number,
    offsetY: number,
    role: PositionedNode['pageRole'],
    tone: PositionedNode['tone'],
    extras?: Partial<PositionedNode>,
  ): PositionedNode => {
    const node = byId.get(part.id)!;
    const metric = metricOf(node);
    const item: PositionedNode = {
      node,
      depth: metric.depth,
      x: part.x + offsetX,
      y: part.y + offsetY,
      width: metric.width,
      height: metric.height,
      theme: metric.theme,
      hue: metric.hue,
      multiline: metric.multiline,
      ...(metric.compact ? { compact: true } : {}),
      ...(role ? { pageRole: role } : {}),
      ...(tone && tone !== 'normal' ? { tone } : {}),
      ...extras,
    };
    pageParts.set(node.id, item);
    return item;
  };

  const addLayout = (
    layout: SubtreeLayout,
    offsetX: number,
    offsetY: number,
    role: PositionedNode['pageRole'],
    tone: PositionedNode['tone'],
    extrasById?: Map<string, Partial<PositionedNode>>,
  ): void => {
    for (const part of layout.parts) {
      addPart(
        part,
        offsetX,
        offsetY,
        role,
        tone,
        extrasById?.get(part.id),
      );
    }
  };

  const horizontalPath = (from: PositionedNode, to: PositionedNode): string => {
    const forward = from.x <= to.x;
    const x1 = forward ? from.x + from.width / 2 : from.x - from.width / 2;
    const x2 = forward ? to.x - to.width / 2 : to.x + to.width / 2;
    const control = (x2 - x1) * 0.55;
    return `M ${x1} ${from.y} C ${x1 + control} ${from.y}, ${x2 - control} ${to.y}, ${x2} ${to.y}`;
  };

  const verticalPath = (from: PositionedNode, to: PositionedNode): string => {
    const y1 = from.y + from.height / 2;
    const y2 = to.y - to.height / 2;
    const middle = (y1 + y2) / 2;
    return `M ${from.x} ${y1} C ${from.x} ${middle}, ${to.x} ${middle}, ${to.x} ${y2}`;
  };

  const addEdge = (
    fromId: string,
    toId: string,
    options: {
      key: string;
      dotted?: boolean;
      tone?: MindMapEdge['tone'];
      path?: string;
      hue?: number;
    },
  ): void => {
    const from = pageParts.get(fromId);
    const to = pageParts.get(toId);
    if (!from || !to || edgeKeys.has(options.key)) return;
    edgeKeys.add(options.key);
    edges.push({
      key: options.key,
      from,
      to,
      path: options.path ?? horizontalPath(from, to),
      hue: options.hue ?? to.hue,
      ...(options.dotted ? { dotted: true } : {}),
      ...(options.tone ? { tone: options.tone } : {}),
    });
  };

  // The focused page tree (or the whole small root tree).
  const pageTree = packSubtree(focus, (child) => visibleNormal.has(child.id));
  const entryExtras = new Map<string, Partial<PositionedNode>>();
  for (const id of entryIds) entryExtras.set(id, { entry: true });
  if (focus.id !== root.id) entryExtras.set(focus.id, { pageFocus: true });
  addLayout(pageTree, 0, 0, undefined, undefined, entryExtras);

  const focusPositioned = pageParts.get(focus.id)!;

  // Dashed lineage, kept to the left of the focused subtree so it never fights
  // the main page for vertical space.
  if (ancestorIds.length > 0) {
    const pathNodes = ancestorIds.map((id) => byId.get(id)!).filter(Boolean);
    const pathMetrics = pathNodes.map((node) => metricOf(node));
    const widestHalf = Math.max(...pathMetrics.map((metric) => metric.width / 2));
    const pathColumnX =
      focusPositioned.x -
      focusPositioned.width / 2 -
      PATH_COLUMN_GAP -
      widestHalf;
    let cursorY = focusPositioned.y;
    const pathPositions = new Map<string, PositionedNode>();
    for (let index = pathNodes.length - 1; index >= 0; index -= 1) {
      const node = pathNodes[index];
      const metric = pathMetrics[index];
      const y = cursorY;
      const part: LocalPart = { id: node.id, x: 0, y: 0 };
      const item = addPart(part, pathColumnX, y, 'path', undefined);
      pathPositions.set(node.id, item);
      cursorY -= metric.height / 2 + PATH_ROW_GAP + (index > 0 ? pathMetrics[index - 1].height / 2 : 0);
    }
    const ordered = ancestorIds.map((id) => pathPositions.get(id)!).filter(Boolean);
    for (let index = 0; index < ordered.length - 1; index += 1) {
      addEdge(ordered[index].node.id, ordered[index + 1].node.id, {
        key: `path-${ordered[index].node.id}-${ordered[index + 1].node.id}`,
        dotted: true,
        tone: 'path',
        path: verticalPath(ordered[index], ordered[index + 1]),
      });
    }
    const last = ordered[ordered.length - 1];
    if (last) {
      addEdge(last.node.id, focus.id, {
        key: `path-${last.node.id}-${focus.id}`,
        dotted: true,
        tone: 'path',
        path: horizontalPath(last, focusPositioned),
      });
    }
  }

  // Normal tree edges.
  for (const id of visibleNormal) {
    const item = pageParts.get(id);
    const node = item?.node;
    if (!item || !node || !node.parentId) continue;
    const parent = pageParts.get(node.parentId);
    if (!parent || !visibleNormal.has(parent.node.id)) continue;
    addEdge(parent.node.id, node.id, { key: `${parent.node.id}-${node.id}` });
  }

  // Shared nodes whose primary ancestor is another rendered block are already
  // inside that block; only top-level shared blocks are materialised here.
  const sharedOrdered = nodes
    .filter((node) => sharedInfos.has(node.id))
    .sort(
      (a, b) =>
        sharedDepth(a) - sharedDepth(b) ||
        (nodeOrder.get(a.id) ?? 0) - (nodeOrder.get(b.id) ?? 0),
    );
  const onRootPage = focus.id === root.id;
  const focusFirstLevelId = focusPath.length > 1 ? focusPath[1] : null;
  const renderedSharedNodes = new Set<string>();
  const branchRoots: MindMapNode[] = [];
  const treeRoots: MindMapNode[] = [];

  for (const node of sharedOrdered) {
    if (renderedSharedNodes.has(node.id)) continue;
    const info = sharedInfos.get(node.id)!;
    if (info.secondaryOf || info.tertiaryOf) continue;
    const descendants = descendantsOfNode(children, node);
    let render = false;
    if (info.kind === 'tree') {
      // Tree-wide same-root shared nodes belong to the root page only.
      render = onRootPage && node.rootId === root.id;
    } else {
      // Branch-shared nodes belong to the focused page for their own
      // first-level branch. Small roots have no focused page, so they stay on
      // the root page.
      const branchPageMatches = onRootPage
        ? !large
        : info.firstLevelId !== null && info.firstLevelId === focusFirstLevelId;
      render =
        branchPageMatches && info.parentIds.some((id) => pageParts.has(id));
    }
    if (!render) continue;
    renderedSharedNodes.add(node.id);
    if (info.kind === 'branch') {
      // A branch block contains ordinary descendants only. A nested
      // tree-wide shared node still belongs in the shared rail.
      for (const id of normalDescendantsOfNode(children, node, sharedIds)) {
        renderedSharedNodes.add(id);
      }
      branchRoots.push(node);
    } else {
      for (const id of descendants) renderedSharedNodes.add(id);
      for (const id of branchSubtreeIds) renderedSharedNodes.delete(id);
      treeRoots.push(node);
    }
  }

  // Branch-shared nodes keep their normal theme and sit beside their visible
  // parents, using the mean parent y.
  for (const node of branchRoots) {
    const info = sharedInfos.get(node.id)!;
    const parents = info.parentIds
      .map((id) => pageParts.get(id))
      .filter((item): item is PositionedNode => Boolean(item));
    const layout = packSubtree(node, (child) => !sharedIds.has(child.id));
    let offsetX =
      (parents.length > 0
        ? Math.max(...parents.map((parent) => parent.x + parent.width / 2))
        : focusPositioned.x + focusPositioned.width / 2) +
      H_GAP -
      layout.minX;
    const targetY =
      parents.length > 0
        ? parents.reduce((sum, parent) => sum + parent.y, 0) / parents.length
        : focusPositioned.y;
    const clearanceX = H_GAP / 2;
    const clearanceY = V_GAP / 2;
    for (let attempt = 0; attempt < pageParts.size + 2; attempt += 1) {
      let shift = 0;
      for (const part of layout.parts) {
        const metric = metricOf(byId.get(part.id)!);
        const left = part.x + offsetX - metric.width / 2;
        const right = part.x + offsetX + metric.width / 2;
        const top = part.y + targetY - metric.height / 2;
        const bottom = part.y + targetY + metric.height / 2;
        for (const other of pageParts.values()) {
          const otherLeft = other.x - other.width / 2;
          const otherRight = other.x + other.width / 2;
          const otherTop = other.y - other.height / 2;
          const otherBottom = other.y + other.height / 2;
          if (
            right <= otherLeft - clearanceX ||
            left >= otherRight + clearanceX ||
            bottom <= otherTop - clearanceY ||
            top >= otherBottom + clearanceY
          ) {
            continue;
          }
          shift = Math.max(shift, otherRight + H_GAP - left);
        }
      }
      if (shift <= 0) break;
      offsetX += shift;
    }
    addLayout(layout, offsetX, targetY, undefined, undefined);
    for (const part of layout.parts) {
      if (part.id === node.id) continue;
      const child = byId.get(part.id)!;
      if (!child.parentId) continue;
      addEdge(child.parentId, child.id, { key: `${child.parentId}-${child.id}` });
    }
    for (const parent of parents) {
      addEdge(parent.node.id, node.id, {
        key: `${parent.node.id}-${node.id}`,
        dotted: true,
      });
    }
  }

  // Tree-wide and cross-tree shared nodes live in a dedicated rail on the far
  // right. Their entire primary subtree is always expanded.
  const mainBounds = [...pageParts.values()].reduce(
    (box, item) => ({
      minX: Math.min(box.minX, item.x - item.width / 2),
      minY: Math.min(box.minY, item.y - item.height / 2),
      maxX: Math.max(box.maxX, item.x + item.width / 2),
      maxY: Math.max(box.maxY, item.y + item.height / 2),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );

  const laneNodeIds = new Set<string>();
  for (const node of treeRoots) {
    laneNodeIds.add(node.id);
    for (const id of descendantsOfNode(children, node)) laneNodeIds.add(id);
  }

  const blocks: TreeBlock[] = [];
  const secondarySpecs: SecondaryBlockSpec[] = [];
  const tertiarySpecs: SecondaryBlockSpec[] = [];
  const secondaryCandidates = [...sharedInfos.values()].filter(
    (entry) =>
      entry.secondaryOf !== null &&
      byId.has(entry.id) &&
      byId.get(entry.id)?.rootId === root.id,
  );
  const secondaryIds = new Set(secondaryCandidates.map((entry) => entry.id));
  const isNestedSecondary = (id: string): boolean => {
    let parentId = byId.get(id)?.parentId ?? null;
    while (parentId) {
      if (secondaryIds.has(parentId)) return true;
      parentId = byId.get(parentId)?.parentId ?? null;
    }
    return false;
  };
  for (const entry of secondaryCandidates
    .filter((candidate) => !isNestedSecondary(candidate.id))
    .sort((a, b) => (nodeOrder.get(a.id) ?? 0) - (nodeOrder.get(b.id) ?? 0))) {
    const secondaryOwner = byId.get(entry.id)!;
    secondarySpecs.push({
      owner: secondaryOwner,
      info: entry,
      layout: packSubtree(
        secondaryOwner,
        (child) =>
          !branchSubtreeIds.has(child.id) && !tertiarySubtreeIds.has(child.id),
      ),
    });
  }
  const tertiaryCandidates = [...sharedInfos.values()].filter(
    (entry) =>
      entry.tertiaryOf !== null &&
      byId.has(entry.id) &&
      byId.get(entry.id)?.rootId === root.id,
  );
  const tertiaryIds = new Set(tertiaryCandidates.map((entry) => entry.id));
  const isNestedTertiary = (id: string): boolean => {
    let parentId = byId.get(id)?.parentId ?? null;
    while (parentId) {
      if (tertiaryIds.has(parentId)) return true;
      parentId = byId.get(parentId)?.parentId ?? null;
    }
    return false;
  };
  for (const entry of tertiaryCandidates
    .filter((candidate) => !isNestedTertiary(candidate.id))
    .sort((a, b) => (nodeOrder.get(a.id) ?? 0) - (nodeOrder.get(b.id) ?? 0))) {
    const tertiaryOwner = byId.get(entry.id)!;
    tertiarySpecs.push({
      owner: tertiaryOwner,
      info: entry,
      layout: packSubtree(
        tertiaryOwner,
        (child) => !branchSubtreeIds.has(child.id),
      ),
    });
  }
  for (const node of treeRoots) {
    const info = sharedInfos.get(node.id)!;
    const layout = packSubtree(
      node,
      (child) =>
        !branchSubtreeIds.has(child.id) &&
        !secondarySubtreeIds.has(child.id) &&
        !tertiarySubtreeIds.has(child.id),
    );
    let minX = layout.minX;
    let maxX = layout.maxX;
    let minY = layout.minY;
    let maxY = layout.maxY;
    blocks.push({
      owner: node,
      info,
      layout,
      minX,
      maxX,
      minY,
      maxY,
    });
  }

  blocks.sort((a, b) => {
    const parentY = (block: TreeBlock): number => {
      const ys = block.info.parentIds
        .map((id) => pageParts.get(id)?.y)
        .filter((value): value is number => value !== undefined);
      return ys.length > 0 ? ys.reduce((sum, value) => sum + value, 0) / ys.length : Infinity;
    };
    const aY = parentY(a);
    const bY = parentY(b);
    return (
      (Number.isFinite(aY) ? aY : Infinity) - (Number.isFinite(bY) ? bY : Infinity) ||
      (nodeOrder.get(a.owner.id) ?? 0) - (nodeOrder.get(b.owner.id) ?? 0)
    );
  });

  if (blocks.length > 0) {
    const maxRootHalfWidth = Math.max(
      ...blocks.map((block) => metricOf(block.owner).width / 2),
    );
    const axisX = mainBounds.maxX + SHARED_LANE_GAP + maxRootHalfWidth;
    let laneCursor = mainBounds.minY;
    for (const block of blocks) {
      const offsetX = axisX;
      const offsetY = laneCursor - block.minY;
      const ownerItemExtras: Partial<PositionedNode> = {
        pageRole: 'tree-shared',
        tone: 'shared',
      };
      const laneExtras = new Map<string, Partial<PositionedNode>>();
      laneExtras.set(block.owner.id, ownerItemExtras);
      for (const part of block.layout.parts) {
        if (part.id === block.owner.id) continue;
        laneExtras.set(part.id, { pageRole: 'tree-shared', tone: 'shared' });
      }
      addLayout(block.layout, offsetX, offsetY, 'tree-shared', 'shared', laneExtras);
      // Edges inside the always-expanded shared subtree.
      for (const part of block.layout.parts) {
        if (part.id === block.owner.id) continue;
        const child = byId.get(part.id)!;
        if (!child.parentId) continue;
        if (!pageParts.has(child.parentId)) continue;
        addEdge(child.parentId, child.id, {
          key: `tree-${child.parentId}-${child.id}`,
          tone: 'shared',
        });
      }
      laneCursor += block.maxY - block.minY + SHARED_LANE_ROW_GAP;
    }

    // Second-level shared nodes form their own column to the right of the
    // complete first-level shared rail, instead of following each owner's
    // variable-width subtree.
    const laneRight = axisX + Math.max(...blocks.map((block) => block.maxX));
    let secondaryColumnRight = laneRight;
    if (secondarySpecs.length > 0) {
      const maxSecondaryHalfWidth = Math.max(
        ...secondarySpecs.map((spec) => metricOf(spec.owner).width / 2),
      );
      const secondaryAxisX = laneRight + SHARED_LANE_GAP + maxSecondaryHalfWidth;
      const orderedSecondary = [...secondarySpecs].sort(
        (a, b) => (nodeOrder.get(a.owner.id) ?? 0) - (nodeOrder.get(b.owner.id) ?? 0),
      );
      secondaryColumnRight =
        secondaryAxisX + Math.max(...secondarySpecs.map((spec) => spec.layout.maxX));
      let columnBottom = -Infinity;
      const secondaryOffsets: Array<{ spec: SecondaryBlockSpec; offsetY: number }> = [];
      for (const spec of orderedSecondary) {
        const offsetY =
          columnBottom === -Infinity
            ? mainBounds.minY - spec.layout.minY
            : columnBottom + SHARED_LANE_ROW_GAP - spec.layout.minY;
        addLayout(
          spec.layout,
          secondaryAxisX,
          offsetY,
          'tree-shared',
          'shared',
        );
        columnBottom = offsetY + spec.layout.maxY;
        secondaryOffsets.push({ spec, offsetY });
      }
      for (const { spec } of secondaryOffsets) {
        for (const part of spec.layout.parts) {
          if (part.id === spec.owner.id) continue;
          const child = byId.get(part.id)!;
          if (!child.parentId || !pageParts.has(child.parentId)) continue;
          addEdge(child.parentId, child.id, {
            key: `secondary-tree-${child.parentId}-${child.id}`,
            tone: 'shared',
          });
        }
        for (const parentId of spec.info.parentIds) {
          if (!pageParts.has(parentId)) continue;
          addEdge(parentId, spec.owner.id, {
            key: `secondary-parent-${parentId}-${spec.owner.id}`,
            tone: 'shared',
            dotted: true,
          });
        }
        for (const part of spec.layout.parts) {
          const nested = byId.get(part.id)!;
          if (part.id === spec.owner.id || !nested.extraParentIds?.length) continue;
          for (const parentId of nested.extraParentIds) {
            if (!pageParts.has(parentId)) continue;
            addEdge(parentId, nested.id, {
              key: `secondary-extra-${parentId}-${nested.id}`,
              tone: 'shared',
              dotted: true,
            });
          }
        }
      }
    }

    // Third-level shared nodes get their own column to the right of the
    // second-level column.
    if (tertiarySpecs.length > 0) {
      const maxTertiaryHalfWidth = Math.max(
        ...tertiarySpecs.map((spec) => metricOf(spec.owner).width / 2),
      );
      const tertiaryAxisX =
        secondaryColumnRight + SHARED_LANE_GAP + maxTertiaryHalfWidth;
      const orderedTertiary = [...tertiarySpecs].sort(
        (a, b) => (nodeOrder.get(a.owner.id) ?? 0) - (nodeOrder.get(b.owner.id) ?? 0),
      );
      let columnBottom = -Infinity;
      const tertiaryOffsets: Array<{ spec: SecondaryBlockSpec; offsetY: number }> = [];
      for (const spec of orderedTertiary) {
        const offsetY =
          columnBottom === -Infinity
            ? mainBounds.minY - spec.layout.minY
            : columnBottom + SHARED_LANE_ROW_GAP - spec.layout.minY;
        addLayout(
          spec.layout,
          tertiaryAxisX,
          offsetY,
          'tree-shared',
          'shared',
        );
        columnBottom = offsetY + spec.layout.maxY;
        tertiaryOffsets.push({ spec, offsetY });
      }
      for (const { spec } of tertiaryOffsets) {
        for (const part of spec.layout.parts) {
          if (part.id === spec.owner.id) continue;
          const child = byId.get(part.id)!;
          if (!child.parentId || !pageParts.has(child.parentId)) continue;
          addEdge(child.parentId, child.id, {
            key: `tertiary-tree-${child.parentId}-${child.id}`,
            tone: 'shared',
          });
        }
        for (const parentId of spec.info.parentIds) {
          if (!pageParts.has(parentId)) continue;
          addEdge(parentId, spec.owner.id, {
            key: `tertiary-parent-${parentId}-${spec.owner.id}`,
            tone: 'shared',
            dotted: true,
          });
        }
        for (const part of spec.layout.parts) {
          const nested = byId.get(part.id)!;
          if (part.id === spec.owner.id || !nested.extraParentIds?.length) continue;
          for (const parentId of nested.extraParentIds) {
            if (!pageParts.has(parentId)) continue;
            addEdge(parentId, nested.id, {
              key: `tertiary-extra-${parentId}-${nested.id}`,
              tone: 'shared',
              dotted: true,
            });
          }
        }
      }
    }

    // Incoming edges are added after every rail block has a position, so one
    // shared block can point at a parent in an earlier block.
    for (const block of blocks) {
      for (const parentId of block.info.parentIds) {
        if (!pageParts.has(parentId)) continue;
        addEdge(parentId, block.owner.id, {
          key: `shared-${parentId}-${block.owner.id}`,
          dotted: true,
          tone: 'shared',
        });
      }
      // Extra-parent links from shared nodes nested inside the always-open
      // block still need dotted edges to rendered parents.
      for (const part of block.layout.parts) {
        const nested = byId.get(part.id)!;
        if (part.id === block.owner.id || !nested.extraParentIds?.length) continue;
        for (const parentId of nested.extraParentIds) {
          if (!pageParts.has(parentId)) continue;
          addEdge(parentId, nested.id, {
            key: `shared-${parentId}-${nested.id}`,
            dotted: true,
            tone: 'shared',
          });
        }
      }
    }

    // A branch block can point at a parent that was not positioned until a
    // later rail block; add those remaining dotted links now that every block
    // has coordinates.
    for (const node of branchRoots) {
      const info = sharedInfos.get(node.id)!;
      for (const parentId of info.parentIds) {
        if (!pageParts.has(parentId)) continue;
        addEdge(parentId, node.id, {
          key: `${parentId}-${node.id}`,
          dotted: true,
        });
      }
    }
  }

  const positioned = [...pageParts.values()];
  const bounds = positioned.reduce(
    (box, item) => ({
      minX: Math.min(box.minX, item.x - item.width / 2),
      minY: Math.min(box.minY, item.y - item.height / 2),
      maxX: Math.max(box.maxX, item.x + item.width / 2),
      maxY: Math.max(box.maxY, item.y + item.height / 2),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );

  return {
    nodes: positioned,
    edges,
    bounds:
      positioned.length > 0
        ? bounds
        : { minX: -200, minY: -120, maxX: 200, maxY: 120 },
    rootId: root.id,
    focusId: focus.id,
    focusPath,
    ancestorIds,
    large,
    entryIds: [...entryIds],
    branchSharedIds: branchRoots.map((node) => node.id),
    treeSharedIds: treeRoots.map((node) => node.id),
  };
}
