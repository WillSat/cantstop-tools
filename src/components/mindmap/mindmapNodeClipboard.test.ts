// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MINDMAP_THEMES, type MindMapNode } from '../../lib/mindmap';
import {
  buildNodeClipboardPayload,
  materializeClipboardPayload,
  parseNodeClipboard,
  type NodeClipboardPayload,
} from './mindmapNodeClipboard';

function node(
  id: string,
  parentId: string | null,
  text: string,
  extra: Partial<MindMapNode> = {},
): MindMapNode {
  return { id, parentId, rootId: '', text, ...extra };
}

function sampleNodes(): MindMapNode[] {
  return [
    node('root', null, 'Root', { x: 10, y: 20, theme: 2 }),
    node('a', 'root', 'A'),
    node('b', 'root', 'B'),
    node('shared', 'a', 'Shared', { extraParentIds: ['b'] }),
    node('leaf', 'shared', 'Leaf'),
    node('outside', 'root', 'Outside'),
  ];
}

describe('node clipboard serialization', () => {
  it('builds a connected subtree payload and round-trips it through JSON', () => {
    const payload = buildNodeClipboardPayload(sampleNodes(), 'a');
    expect(payload).not.toBeNull();
    expect(payload!.app).toBe('cantstop-mindmap-clipboard');
    expect(payload!.version).toBe(1);
    expect(payload!.rootId).toBe('a');
    expect(payload!.nodes.map((entry) => entry.id).sort()).toEqual(['a', 'leaf', 'shared']);
    // The payload may reference a parent outside the subtree; materializing
    // drops links that cannot be remapped inside the destination map.
    const serialized = JSON.stringify(payload);
    const parsed = parseNodeClipboard(JSON.parse(serialized));
    expect(parsed).not.toBeNull();
    expect(parsed!.rootId).toBe('a');
    expect(parsed!.nodes).toHaveLength(3);
    const shared = parsed!.nodes.find((entry) => entry.id === 'shared')!;
    expect(shared.extraParentIds).toEqual(['b']);
    const pasted = materializeClipboardPayload(parsed!, node('dest', null, 'Dest'), 'dest');
    expect(pasted.nodes.find((entry) => entry.text === 'Shared')!.extraParentIds).toBeUndefined();
  });

  it('keeps shared links that stay inside the copied subtree', () => {
    const payload = buildNodeClipboardPayload(sampleNodes(), 'root');
    const parsed = parseNodeClipboard(JSON.parse(JSON.stringify(payload)));
    expect(parsed!.nodes).toHaveLength(6);
    expect(parsed!.nodes.find((entry) => entry.id === 'shared')!.extraParentIds).toEqual(['b']);
  });

  it('returns null when the subtree root does not exist', () => {
    expect(buildNodeClipboardPayload(sampleNodes(), 'missing')).toBeNull();
  });

  it('validates payload structure and normalizes node fields', () => {
    const parsed = parseNodeClipboard({
      app: 'cantstop-mindmap-clipboard',
      version: 1,
      rootId: 'r',
      nodes: [
        { id: 'r', parentId: null, text: 'x'.repeat(2500), x: 4, y: 5, theme: 99, collapsed: true },
        {
          id: 'c',
          parentId: 'r',
          text: 'Child',
          theme: 1.6,
          highlighted: true,
          extraParentIds: ['r', 'c', 'unknown', 'dup', 'dup'],
        },
        { id: 'dup', parentId: 'r', text: 'Dup' },
        { id: 'dup', parentId: 'r', text: 'Duplicate id is skipped' },
      ],
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.nodes).toHaveLength(3);
    const root = parsed!.nodes.find((entry) => entry.id === 'r')!;
    expect(root.text).toHaveLength(2000);
    expect(root.theme).toBe(MINDMAP_THEMES.length - 1);
    expect(root.collapsed).toBe(true);
    expect(root.x).toBe(4);
    const child = parsed!.nodes.find((entry) => entry.id === 'c')!;
    expect(child.theme).toBe(2);
    expect(child.highlighted).toBe(true);
    expect(child.extraParentIds).toEqual(['r', 'unknown', 'dup']);
  });

  it('rejects malformed or disconnected payloads', () => {
    const valid = {
      app: 'cantstop-mindmap-clipboard',
      version: 1,
      rootId: 'r',
      nodes: [{ id: 'r', parentId: null, text: 'Root' }],
    };
    expect(parseNodeClipboard(null)).toBeNull();
    expect(parseNodeClipboard('nope')).toBeNull();
    expect(parseNodeClipboard({ ...valid, app: 'other' })).toBeNull();
    expect(parseNodeClipboard({ ...valid, version: 2 })).toBeNull();
    expect(parseNodeClipboard({ ...valid, rootId: 'missing' })).toBeNull();
    expect(parseNodeClipboard({ ...valid, nodes: [] })).toBeNull();
    expect(
      parseNodeClipboard({
        ...valid,
        nodes: [
          { id: 'r', parentId: null, text: 'Root' },
          { id: 'lost', parentId: 'missing', text: 'Lost' },
        ],
      }),
    ).toBeNull();
    expect(
      parseNodeClipboard({
        ...valid,
        nodes: [
          { id: 'r', parentId: null, text: 'Root' },
          { id: 'a', parentId: 'b', text: 'A' },
          { id: 'b', parentId: 'a', text: 'B' },
        ],
      }),
    ).toBeNull();
    expect(
      parseNodeClipboard({
        ...valid,
        nodes: [{ id: 'r', parentId: 7, text: 'Invalid parent' }],
      }),
    ).toBeNull();
    expect(
      parseNodeClipboard({
        ...valid,
        nodes: Array.from({ length: 5001 }, (_, index) => ({
          id: `n${index}`,
          parentId: index === 0 ? null : `n${index - 1}`,
          text: 'Too many',
        })),
      }),
    ).toBeNull();
    expect(
      parseNodeClipboard({
        ...valid,
        nodes: [
          { id: 'r', parentId: null, text: 'Root' },
          { id: 'c', parentId: 'r', text: 42 },
        ],
      }),
    ).toMatchObject({ rootId: 'r', nodes: [{ id: 'r' }] });
  });

  it('materializes a subtree as a child with fresh ids and remapped links', () => {
    const payload = buildNodeClipboardPayload(sampleNodes(), 'root')!;
    const destinationRoot = node('dest-root', null, 'Destination root');
    const destinationParent = node('dest-parent', 'dest-root', 'Destination parent');
    const result = materializeClipboardPayload(payload, destinationParent, destinationRoot.id);
    expect(result.nodes).toHaveLength(6);
    expect(result.newRootId).not.toBe('root');
    const byNewId = new Map(result.nodes.map((entry) => [entry.id, entry]));
    const newRoot = byNewId.get(result.newRootId)!;
    expect(newRoot.parentId).toBe('dest-parent');
    expect(newRoot.rootId).toBe('dest-root');
    expect(newRoot.text).toBe('Root');
    // Roots keep x/y/theme only when duplicated as a root, not when pasted as a child.
    expect(newRoot.x).toBeUndefined();
    expect(newRoot.theme).toBeUndefined();
    const newIds = new Set(result.nodes.map((entry) => entry.id));
    for (const entry of result.nodes) {
      expect(newIds.has(entry.id)).toBe(true);
    }
    const oldA = payload.nodes.find((entry) => entry.id === 'a')!;
    const oldShared = payload.nodes.find((entry) => entry.id === 'shared')!;
    const oldB = payload.nodes.find((entry) => entry.id === 'b')!;
    // Locate the new nodes through the parent chain by text.
    const newA = result.nodes.find((entry) => entry.text === 'A')!;
    const newB = result.nodes.find((entry) => entry.text === 'B')!;
    const newShared = result.nodes.find((entry) => entry.text === 'Shared')!;
    expect(newA.id).not.toBe(oldA.id);
    expect(newB.id).not.toBe(oldB.id);
    expect(newShared.parentId).toBe(newA.id);
    expect(newShared.extraParentIds).toEqual([newB.id]);
    expect(newShared.rootId).toBe('dest-root');
    expect(newIds.has(oldShared.id)).toBe(false);
  });

  it('duplicates a root subtree as a new root using the requested position', () => {
    const payload = buildNodeClipboardPayload(sampleNodes(), 'root')!;
    const result = materializeClipboardPayload(payload, null, 'ignored', { x: 80, y: 160 });
    const newRoot = result.nodes.find((entry) => entry.id === result.newRootId)!;
    expect(newRoot.parentId).toBeNull();
    expect(newRoot.rootId).toBe(result.newRootId);
    expect(newRoot.theme).toBe(2);
    expect(newRoot.x).toBe(80);
    expect(newRoot.y).toBe(160);
    const child = result.nodes.find((entry) => entry.text === 'A')!;
    expect(child.parentId).toBe(result.newRootId);
    expect(child.rootId).toBe(result.newRootId);
    // Round-trip the materialized nodes through the clipboard validator too.
    const reparsed = parseNodeClipboard({
      app: 'cantstop-mindmap-clipboard',
      version: 1,
      rootId: result.newRootId,
      nodes: result.nodes,
    });
    expect(reparsed).not.toBeNull();
    expect(reparsed!.nodes).toHaveLength(result.nodes.length);
  });

  it('keeps the source root placement when duplicating without an explicit position', () => {
    const payload: NodeClipboardPayload = {
      app: 'cantstop-mindmap-clipboard',
      version: 1,
      rootId: 'r',
      nodes: [node('r', null, 'Root', { x: 33, y: 44, theme: 4 }), node('c', 'r', 'Child')],
    };
    const result = materializeClipboardPayload(payload, null, 'ignored');
    const newRoot = result.nodes.find((entry) => entry.id === result.newRootId)!;
    expect(newRoot.x).toBe(33);
    expect(newRoot.y).toBe(44);
    expect(newRoot.theme).toBe(4);
  });
});
