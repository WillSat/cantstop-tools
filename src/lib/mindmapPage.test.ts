// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BRANCH_BUTTON_WIDTH, measureNodeWidth, type MindMapNode } from './mindmap';
import { layoutMindMapPage, type MindMapPageLayout } from './mindmapPage';

function node(
  id: string,
  parentId: string | null = 'root',
  extraParentIds?: string[],
): MindMapNode {
  return { id, parentId, rootId: 'root', text: id, extraParentIds };
}

function tree(branches: number, leaves: number) {
  const nodes = [node('root', null)];
  for (let i = 0; i < branches; i++) {
    const branch = 'b' + i;
    nodes.push(node(branch));
    for (let j = 0; j < leaves; j++) nodes.push(node(branch + '-' + j, branch));
  }
  return nodes;
}

function checkGeometry({ nodes, edges, bounds }: MindMapPageLayout) {
  expect(new Set(nodes.map((n) => n.node.id)).size).toBe(nodes.length);
  for (const [i, a] of nodes.entries()) {
    expect(a.x - a.width / 2).toBeGreaterThanOrEqual(bounds.minX);
    expect(a.y - a.height / 2).toBeGreaterThanOrEqual(bounds.minY);
    expect(a.x + a.width / 2).toBeLessThanOrEqual(bounds.maxX);
    expect(a.y + a.height / 2).toBeLessThanOrEqual(bounds.maxY);
    for (const b of nodes.slice(i + 1)) {
      if (
        Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
        Math.abs(a.y - b.y) < (a.height + b.height) / 2
      )
        throw new Error(`Overlapping nodes ${a.node.id} and ${b.node.id}`);
    }
  }
  for (const edge of edges) expect(edge.path).not.toMatch(/NaN|Infinity/);
}

describe('mind map branch placement', () => {
  it('balances an ordered tree on wide screens and keeps narrow layouts one-sided', () => {
    const nodes = tree(6, 3);
    const wide = layoutMindMapPage(nodes, { rootId: 'root', aspect: 1.85 });
    const narrow = layoutMindMapPage(nodes, { rootId: 'root', aspect: 0.48 });
    const manual = layoutMindMapPage(nodes, { rootId: 'root', aspect: 1.85, direction: 'right' });
    const onLeft = wide.nodes.filter((n) => n.x < 0 && n.depth === 1);
    expect(onLeft.map((item) => item.node.id)).toEqual(['b3', 'b4', 'b5']);
    expect(onLeft[0].y).toBeLessThan(onLeft[1].y);
    expect(narrow.bounds).toEqual(manual.bounds);
    expect(manual.nodes.every((n) => n.x >= 0)).toBe(true);
    expect(wide.bounds.maxY - wide.bounds.minY).toBeLessThan(
      (manual.bounds.maxY - manual.bounds.minY) * 0.6,
    );
    expect(wide.nodes).toHaveLength(nodes.length);
    expect(wide.edges).toHaveLength(nodes.length - 1);
    checkGeometry(wide);
    checkGeometry(narrow);
  });

  it('balances by occupied height and keeps a branch on its side while editing', () => {
    const nodes = tree(5, 0);
    for (let i = 0; i < 5; i++) nodes.push(node('leaf' + i, 'b0'));
    const options = { rootId: 'root', direction: 'both' as const };
    const page = layoutMindMapPage(nodes, options);
    const left = new Set(page.nodes.filter((n) => n.x < 0).map((n) => n.node.id));
    expect(left).toEqual(new Set(['b1', 'b2', 'b3', 'b4']));
    const edited = nodes.map((n) =>
      n.id === 'b4' ? { ...n, text: 'A very long label\n'.repeat(18) } : n,
    );
    const typing = layoutMindMapPage(edited, { ...options, editingId: 'b4', editingLeft: left });
    expect(typing.nodes.filter((n) => n.x < 0).map((n) => n.node.id)).toEqual([...left]);
    checkGeometry(typing);
    checkGeometry(layoutMindMapPage(edited, options));
  });

  it('includes the branch button in each card and clears the lineage on a focused page', () => {
    const nodes = tree(8, 14);
    const options = { rootId: 'root', direction: 'both' as const };
    const main = layoutMindMapPage(nodes, options);
    expect(main.large).toBe(true);
    expect(main.entryIds).toHaveLength(8);
    for (const item of main.nodes.filter((n) => n.entry)) {
      expect(item.width).toBe(measureNodeWidth(item.node, item.depth) + BRANCH_BUTTON_WIDTH);
    }
    expect(main.bounds.minX).toBe(Math.min(...main.nodes.map((n) => n.x - n.width / 2)));
    expect(main.bounds.maxX).toBe(Math.max(...main.nodes.map((n) => n.x + n.width / 2)));
    const page = layoutMindMapPage(nodes, { ...options, path: ['b7'] });
    const path = page.nodes.find((n) => n.pageRole === 'path')!;
    expect(path.x).toBe(0);
    expect(path.y).toBeLessThan(0);
    expect(page.entryIds).toHaveLength(0);
    expect(page.nodes).toHaveLength(16);
    expect(page.edges.filter((e) => e.tone === 'path')).toHaveLength(1);
    checkGeometry(main);
    checkGeometry(page);
  });

  it('aligns shared columns with their parents, keeping all incoming edges and no overlaps', () => {
    const nodes = tree(4, 2);
    nodes.push(
      node('same', 'b1-0', ['b1-1']),
      node('ab', 'b0-0', ['b1-0']),
      node('cd', 'b2-0', ['b3-0']),
      node('second', 'ab', ['cd']),
      node('third', 'second', ['b1-0']),
      node('nested', 'third'),
    );
    const page = layoutMindMapPage(nodes, { rootId: 'root' });
    const find = (id: string) => page.nodes.find((n) => n.node.id === id)!;
    expect(page.nodes).toHaveLength(nodes.length);
    expect(page.branchSharedIds).toContain('same');
    expect(find('ab').y).toBe((find('b0-0').y + find('b1-0').y) / 2);
    expect(find('second').x).toBeGreaterThan(find('ab').x);
    expect(find('third').x).toBeGreaterThan(find('second').x);
    for (const id of ['same', 'ab', 'cd', 'second', 'third']) {
      expect(page.edges.filter((e) => e.to.node.id === id && e.dotted)).toHaveLength(2);
    }
    checkGeometry(page);
  });
});
