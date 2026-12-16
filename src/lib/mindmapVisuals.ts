import type { MindMapEdge, PositionedNode } from './mindmap';
import { MINDMAP_SHARED_HUE } from './mindmapPage';

// Share geometry and colour between the interactive canvas and exported pages.
export function nodeVisual(item: PositionedNode, dark: boolean) {
  const shared = item.tone === 'shared';
  const hue = shared ? MINDMAP_SHARED_HUE : item.hue;
  if (item.pageRole === 'path') {
    return {
      hue,
      radius: 18,
      surface: dark ? '#212422' : '#f0efe9',
      ink: dark ? '#c5cbc5' : '#585f5b',
      border: dark ? '#4a504c' : '#d0d3cd',
    };
  }
  if (item.depth === 0 || (item.pageFocus && !item.node.highlighted)) {
    return {
      hue,
      radius: 26,
      surface: `hsl(${hue} 30% ${dark ? 34 : 31}%)`,
      ink: '#fffdf8',
      border: null,
    };
  }
  if (item.node.highlighted) {
    return {
      hue: 43,
      radius: 18,
      surface: dark ? '#46391e' : '#f9e8b9',
      ink: dark ? '#ffe8a5' : '#513a0b',
      border: dark ? '#a88336' : '#dab968',
    };
  }
  const prominent = item.depth === 1 || item.pageFocus || item.entry || shared;
  return {
    hue,
    radius: prominent ? 20 : 16,
    surface: prominent
      ? `hsl(${hue} ${dark ? '18% 21%' : '32% 92%'})`
      : dark
        ? '#262826'
        : '#fffefb',
    border: `hsl(${hue} 28% ${dark ? 74 : 31}% / ${prominent ? 0.34 : 0.21})`,
    ink: prominent ? `hsl(${hue} 30% ${dark ? 90 : 19}%)` : dark ? '#eeede8' : '#262823',
  };
}

export function edgeVisual(edge: MindMapEdge, dark: boolean, selected = false) {
  const hue = edge.tone === 'shared' ? MINDMAP_SHARED_HUE : edge.hue;
  const primary = edge.from.depth === 0 || edge.from.pageFocus;
  if (selected) return { color: `hsl(${hue} 48% ${dark ? 72 : 39}%)`, width: 4.5 };
  if (edge.tone === 'path') return { color: dark ? '#858b88' : '#989d98', width: 2 };
  return {
    color: `hsl(${hue} 28% ${dark ? 72 : 41}% / ${primary ? 0.72 : 0.56})`,
    width: primary ? 3.5 : 2.6,
  };
}
