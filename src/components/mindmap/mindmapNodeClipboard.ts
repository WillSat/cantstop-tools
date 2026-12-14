import { MINDMAP_THEMES, descendantsOf, type MindMapNode } from '../../lib/mindmap';
import { uid } from '../../lib/utils';

export interface NodeClipboardPayload {
  app: 'cantstop-mindmap-clipboard';
  version: 1;
  rootId: string;
  nodes: MindMapNode[];
}

const NODE_CLIPBOARD_APP = 'cantstop-mindmap-clipboard';
const MAX_CLIPBOARD_NODES = 5000;
const MAX_NODE_TEXT = 2000;

/**
 * Parse and validate clipboard JSON. The payload must be one connected subtree
 * rooted at `rootId`; anything else could corrupt the document.
 */
export function parseNodeClipboard(value: unknown): NodeClipboardPayload | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.app !== NODE_CLIPBOARD_APP || raw.version !== 1) return null;
  if (typeof raw.rootId !== 'string' || !Array.isArray(raw.nodes)) return null;
  if (raw.nodes.length === 0 || raw.nodes.length > MAX_CLIPBOARD_NODES) return null;

  const nodes: MindMapNode[] = [];
  const seen = new Set<string>();
  for (const entry of raw.nodes) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.id !== 'string' || !record.id || seen.has(record.id)) continue;
    if (record.parentId !== null && typeof record.parentId !== 'string') continue;
    if (typeof record.text !== 'string') continue;
    seen.add(record.id);
    const extraParentIds = Array.isArray(record.extraParentIds)
      ? record.extraParentIds.filter(
          (id): id is string => typeof id === 'string' && id !== record.id,
        )
      : undefined;
    nodes.push({
      id: record.id,
      parentId: (record.parentId as string | null | undefined) ?? null,
      rootId: typeof record.rootId === 'string' ? record.rootId : record.id,
      text: record.text.slice(0, MAX_NODE_TEXT),
      collapsed: record.collapsed === true,
      ...(record.highlighted === true ? { highlighted: true } : {}),
      ...(extraParentIds && extraParentIds.length > 0
        ? { extraParentIds: Array.from(new Set(extraParentIds)) }
        : {}),
      ...(typeof record.x === 'number' && Number.isFinite(record.x) ? { x: record.x } : {}),
      ...(typeof record.y === 'number' && Number.isFinite(record.y) ? { y: record.y } : {}),
      ...(typeof record.theme === 'number' && Number.isFinite(record.theme)
        ? { theme: Math.max(0, Math.min(MINDMAP_THEMES.length - 1, Math.round(record.theme))) }
        : {}),
    });
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const root = byId.get(raw.rootId);
  if (!root) return null;
  const children = new Map<string, MindMapNode[]>();
  for (const node of nodes) {
    if (node.id === root.id) continue;
    if (!node.parentId || !byId.has(node.parentId)) return null;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const reachable = new Set<string>([root.id]);
  const queue = [root.id];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const child of children.get(current) ?? []) {
      if (!reachable.has(child.id)) {
        reachable.add(child.id);
        queue.push(child.id);
      }
    }
  }
  if (reachable.size !== nodes.length) return null;
  return { app: NODE_CLIPBOARD_APP, version: 1, rootId: root.id, nodes };
}

export function buildNodeClipboardPayload(
  nodes: MindMapNode[],
  rootId: string,
): NodeClipboardPayload | null {
  if (!nodes.some((node) => node.id === rootId)) return null;
  const ids = descendantsOf(nodes, rootId);
  const subtree = nodes.filter((node) => ids.has(node.id));
  return {
    app: NODE_CLIPBOARD_APP,
    version: 1,
    rootId,
    nodes: subtree,
  };
}

export interface ClipboardMaterializeOptions {
  rootPosition?: { x: number; y: number };
}

/**
 * Clone a clipboard subtree into a destination map. Every node gets a fresh id;
 * an ordinary node is attached under `destinationParent`, while a root payload
 * stays a root (with optional placement).
 */
export function materializeClipboardPayload(
  payload: NodeClipboardPayload,
  destinationParent: MindMapNode | null,
  destinationRootId: string,
  rootPosition?: ClipboardMaterializeOptions['rootPosition'],
): { nodes: MindMapNode[]; newRootId: string } {
  const idMap = new Map(payload.nodes.map((node) => [node.id, uid()]));
  const newRootId = idMap.get(payload.rootId)!;
  const destinationParentId = destinationParent?.id ?? null;
  const nodes = payload.nodes.map((node) => {
    const isSourceRoot = node.id === payload.rootId;
    const newId = idMap.get(node.id)!;
    const parentId = isSourceRoot
      ? destinationParentId
      : node.parentId
        ? (idMap.get(node.parentId) ?? null)
        : null;
    // Shared-node links that point outside the copied subtree cannot be kept.
    const rootId = destinationParent ? destinationRootId : newRootId;
    const extraParentIds = node.extraParentIds
      ?.map((id) => idMap.get(id))
      .filter((id): id is string => Boolean(id) && id !== newId && id !== parentId);
    const next: MindMapNode = {
      id: newId,
      parentId,
      rootId,
      text: node.text,
      ...(node.collapsed ? { collapsed: true } : {}),
      ...(node.highlighted ? { highlighted: true } : {}),
      ...(extraParentIds && extraParentIds.length > 0
        ? { extraParentIds: Array.from(new Set(extraParentIds)) }
        : {}),
    };
    if (!destinationParent && isSourceRoot) {
      next.theme = node.theme ?? 0;
      next.x = rootPosition?.x ?? node.x ?? 0;
      next.y = rootPosition?.y ?? node.y ?? 0;
    }
    return next;
  });
  return { nodes, newRootId };
}

export async function writeTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.left = '-100000px';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

export async function readTextFromClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
  } catch {
    /* permission denied */
  }
  return null;
}
