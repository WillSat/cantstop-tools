import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { t } from '../../lib/i18n';
import { useTheme, type ResolvedTheme, type ThemePreference } from '../../hooks/useTheme';
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  DownloadIcon,
  LockIcon,
  PlusIcon,
  UnlockIcon,
} from '../icons';
import { useToast } from '../ui/Toast';
import { clamp, cn, uid } from '../../lib/utils';
import { MM_GLASS as GLASS } from './mindmapStyles';
import { MindMapOverview, type MindMapOverviewActionError } from './MindMapOverview';
import {
  MINDMAP_IMAGE_PADDING,
  downloadBlobFile,
  exportMindMap,
  exportMindMapBackup,
  renderMindMapImage,
} from '../../lib/mindmapExport';
import { edgeVisual } from '../../lib/mindmapVisuals';
import { subscribeLatexMetrics } from '../../lib/latexMetrics';
import { MindMapThemeToggle } from './MindMapThemeToggle';
import { MindMapOutline } from './MindMapOutline';
import { MindMapSettingsPanel, type ZoomMode } from './MindMapSettingsPanel';
import { NodeCard } from './MindMapNodeCard';
import { CanvasViewIcon, MoreIcon, OutlineViewIcon } from './MindMapIcons';
import { MindMapNodeMenu } from './MindMapNodeMenu';
import { MindMapExportMenu, MindMapRootPagesMenu } from './MindMapMenus';
import { MindMapZoomControls } from './MindMapZoomControls';
import { CanvasPattern } from './MindMapCanvasPattern';
import {
  IS_SAFARI,
  BRANCH_DIRECTION_KEY,
  readBranchDirection,
  VIEW_MODE_KEY,
  ZOOM_MODE_KEY,
  browserTopBarColor,
  readViewMode,
  readZoomMode,
  themeHue,
  type ViewMode,
} from './mindmapEditorChrome';
import {
  buildNodeClipboardPayload,
  materializeClipboardPayload,
  parseNodeClipboard,
  readTextFromClipboard,
  writeTextToClipboard,
  type NodeClipboardPayload,
} from './mindmapNodeClipboard';
import {
  MindMapErrorBanner,
  MindMapErrorScreen,
  MindMapLoadingState,
  MindMapSaveStatus,
} from './MindMapStorageUi';
import { useMindMapPersistence } from './useMindMapPersistence';
import {
  DEFAULT_APPEARANCE,
  MINDMAP_THEMES,
  canvasBackgroundColor,
  canvasFontFamily,
  descendantCounts,
  descendantsOf,
  rootOf,
  summarizeMindMapFile,
  type MindMapAppearance,
  type MindMapFileRecord,
  type MindMapFileSummary,
  type MindMapNode,
  type PositionedNode,
} from '../../lib/mindmap';
import {
  MINDMAP_LARGE_TREE_THRESHOLD,
  classifyMindMapSharedNodes,
  layoutMindMapPage,
} from '../../lib/mindmapPage';
import {
  classifyStorageError,
  createMindMapFile,
  deleteMindMapFile,
  estimateMindMapStorage,
  getMindMapStorageInfo,
  importMindMapEntries,
  initializeMindMapStorage,
  listMindMapFiles,
  loadMindMapFile,
  mergePendingJournalRecord,
  readMindMapPendingJournal,
  renameMindMapFile,
  repairMindMapIndex,
  setMindMapFileLocked,
  type MindMapStorageError,
  type MindMapStorageEstimate,
  type MindMapStorageInitResult,
} from '../../lib/mindmapStorage';
import { parseMindMapImport, type MindMapImportFile } from '../../lib/mindmapDocument';

// Leave space for the top bar and zoom controls without sacrificing the
// centre of short or narrow screens to fixed desktop margins.
function canvasArea(width: number, height: number) {
  const side = clamp(width * 0.055, 18, 94);
  const top = clamp(height * 0.105, 58, 108);
  const bottom = clamp(height * 0.12, 72, 120);
  const usableWidth = Math.max(1, width - 2 * side);
  const usableHeight = Math.max(1, height - top - bottom);
  return {
    usableWidth,
    usableHeight,
    centerY: top + usableHeight / 2,
    aspect: usableWidth / usableHeight,
  };
}

interface SafariGestureEvent extends Event {
  readonly scale: number;
  readonly clientX?: number;
  readonly clientY?: number;
}

interface MindMapEditorProps {
  file: MindMapFileRecord;
  initialRootEdit?: boolean;
  onBack: () => void;
  onFileSaved: (record: MindMapFileRecord) => void;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onThemeChange: (theme: ThemePreference) => void;
}

function MindMapEditor({
  file,
  initialRootEdit = false,
  onBack,
  onFileSaved,
  theme,
  resolvedTheme,
  onThemeChange,
}: MindMapEditorProps) {
  const toast = useToast();
  // The parent passes the freshest saved snapshot (including after an HMR
  // remount), so the editor can initialize synchronously from it.
  const initialFile = file;
  const firstRootId = initialFile.nodes.find((node) => node.parentId === null)?.id ?? null;
  const [nodes, setNodes] = useState<MindMapNode[]>(initialFile.nodes);
  const [activeRootId, setActiveRootId] = useState<string | null>(firstRootId);
  const [pagePath, setPagePath] = useState<string[]>([]);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const undoRef = useRef<MindMapNode[] | null>(initialRootEdit ? initialFile.nodes : null);

  const [selectedId, setSelectedId] = useState<string | null>(initialRootEdit ? firstRootId : null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(initialRootEdit ? firstRootId : null);
  const [latexVersion, setLatexVersion] = useState(0);
  const [direction, setDirection] = useState(readBranchDirection);
  useEffect(() => {
    try {
      localStorage.setItem(BRANCH_DIRECTION_KEY, direction);
    } catch {
      // The layout remains usable when storage is disabled.
    }
  }, [direction]);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(readZoomMode);
  const [viewMode, setViewMode] = useState<ViewMode>(readViewMode);
  const [nodeMenuOpen, setNodeMenuOpen] = useState(false);
  const [minimalZoom, setMinimalZoom] = useState(false);
  const [locked, setLocked] = useState(initialFile.locked);
  const [appearance, setAppearance] = useState<MindMapAppearance>(
    initialFile.appearance ?? DEFAULT_APPEARANCE,
  );
  const appearanceRef = useRef<MindMapAppearance>(appearance);
  appearanceRef.current = appearance;
  const viewportRef = useRef({ x: 0, y: 0, z: 1 });
  const [leaveBlocked, setLeaveBlocked] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{
    backend: ReturnType<typeof getMindMapStorageInfo>['backend'];
    estimate?: MindMapStorageEstimate;
  }>(() => ({ backend: getMindMapStorageInfo().backend }));
  const {
    fileState,
    saveState,
    saveError,
    retrying: retryingSave,
    updateFile,
    requestSave,
    flush,
    retrySave,
    discardPending,
  } = useMindMapPersistence({
    initialRecord: initialFile,
    nodesRef,
    appearanceRef,
    viewportRef,
    onSaved: onFileSaved,
  });

  // Persist content edits (nodes/appearance) through the debounced autosave.
  const lastWatchedRef = useRef({ nodes, appearance });
  useEffect(() => {
    const previous = lastWatchedRef.current;
    if (previous.nodes === nodes && previous.appearance === appearance) return;
    lastWatchedRef.current = { nodes, appearance };
    requestSave();
  }, [appearance, nodes, requestSave]);

  useEffect(() => {
    if (saveState === 'saved') setLeaveBlocked(false);
  }, [saveState]);

  const browserTopColor = useMemo(
    () =>
      browserTopBarColor(
        canvasBackgroundColor(appearance.background, resolvedTheme === 'dark'),
        resolvedTheme === 'dark',
      ),
    [appearance.background, resolvedTheme],
  );

  // Safari's compact/glass toolbar samples theme-color; match the actual top
  // bar glass instead of the canvas behind it.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const timer = window.setTimeout(() => meta.setAttribute('content', browserTopColor), 0);
    return () => {
      window.clearTimeout(timer);
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#121310' : '#f7f5ef');
    };
  }, [browserTopColor, resolvedTheme]);

  useLayoutEffect(() => {
    // Safari 26 paints its compact glass toolbar from the document background
    // behind the fixed canvas. Keep html/body in sync with the top bar glass.
    const color = browserTopColor;
    const root = document.documentElement;
    const body = document.body;
    const previousRoot = root.style.backgroundColor;
    const previousBody = body.style.backgroundColor;
    root.style.backgroundColor = color;
    body.style.backgroundColor = color;
    return () => {
      root.style.backgroundColor = previousRoot;
      body.style.backgroundColor = previousBody;
    };
  }, [browserTopColor]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousRootOverflow;
      body.style.overflow = previousBodyOverflow;
    };
  }, []);

  useEffect(() => {
    const resetScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      const root = document.documentElement;
      const body = document.body;
      if (root.scrollTop !== 0) root.scrollTop = 0;
      if (root.scrollLeft !== 0) root.scrollLeft = 0;
      if (body.scrollTop !== 0) body.scrollTop = 0;
      if (body.scrollLeft !== 0) body.scrollLeft = 0;
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest('[data-mm-ui]') ||
          target.closest('[data-mm-scroll]') ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      resetScroll();
    };
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('scroll', onScroll, true);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('scroll', resetScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('scroll', onScroll, true);
      visualViewport?.removeEventListener('scroll', resetScroll);
    };
  }, []);
  useEffect(() => subscribeLatexMetrics(() => setLatexVersion((value) => value + 1)), []);

  const roots = useMemo(() => nodes.filter((node) => node.parentId === null), [nodes]);
  const activeRoot = roots.find((node) => node.id === activeRootId) ?? roots[0] ?? null;
  const activeRootKey = activeRoot?.id ?? '';

  const [canvasSize, setCanvasSize] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const aspect = canvasArea(canvasSize.width, canvasSize.height).aspect;
  // While typing, remeasure the labels but keep each branch on its current side.
  const editingSides = useRef<{ id: string; left: Set<string> } | null>(null);
  const layout = useMemo(() => {
    // `latexVersion` is an intentional invalidation trigger: formula metrics
    // arrive asynchronously and must re-run the layout measurement.
    void latexVersion;
    return layoutMindMapPage(nodes, {
      rootId: activeRootKey,
      path: pagePath,
      editingLeft:
        editingId && editingSides.current?.id === editingId ? editingSides.current.left : undefined,
      aspect,
      direction,
      fontFamily: canvasFontFamily(appearance.font),
      editingId,
    });
  }, [activeRootKey, appearance.font, aspect, direction, editingId, latexVersion, nodes, pagePath]);
  useLayoutEffect(() => {
    if (!editingId) editingSides.current = null;
    else if (editingSides.current?.id !== editingId) {
      const left = new Set(
        layout.nodes
          .filter((item) => item.x < 0 && item.node.parentId === layout.focusId)
          .map((item) => item.node.id),
      );
      editingSides.current = { id: editingId, left };
    }
  }, [editingId, layout]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    if (!settingsOpen) return;
    let cancelled = false;
    void estimateMindMapStorage().then((estimate) => {
      if (!cancelled) {
        setStorageInfo({ backend: getMindMapStorageInfo().backend, estimate });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [settingsOpen]);
  const [exportOpen, setExportOpen] = useState(false);
  const [rootMenuOpen, setRootMenuOpen] = useState(false);
  const rootMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [rootMenuPosition, setRootMenuPosition] = useState<{ left: number; top: number } | null>(
    null,
  );
  const [exporting, setExporting] = useState(false);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialFile.name);

  const shellRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const zoomLayerRef = useRef<HTMLDivElement>(null);
  const zoomLabelRef = useRef<HTMLSpanElement>(null);
  const minimalZoomRef = useRef(false);
  const viewportAnimationRef = useRef(0);
  const rasterTimerRef = useRef(0);
  const previousSizeRef = useRef({ width: 0, height: 0 });
  const trackpadWheelRef = useRef(false);
  const lastWheelAtRef = useRef(0);
  const safariPinchRef = useRef<{
    active: boolean;
    scale: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const pinchWheelRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    x: number;
    y: number;
  } | null>(null);

  const selected = nodes.find((node) => node.id === selectedId) ?? null;
  const childCounts = useMemo(() => descendantCounts(nodes), [nodes]);

  const rootSummary = useMemo(
    () =>
      roots.map((root) => ({
        id: root.id,
        text: root.text.trim() || t('Untitled root', '未命名根节点'),
        theme: root.theme ?? 0,
        descendants: childCounts.get(root.id) ?? 0,
        large: (childCounts.get(root.id) ?? 0) >= MINDMAP_LARGE_TREE_THRESHOLD,
      })),
    [childCounts, roots],
  );
  const activeRootSummary =
    rootSummary.find((root) => root.id === activeRootKey) ?? rootSummary[0] ?? null;

  const resetPageSelection = useCallback(() => {
    setSelectedId(null);
    setEditingId(null);
    setGroupIds([]);
    setNodeMenuOpen(false);
  }, []);

  const selectRootPage = useCallback(
    (rootId: string) => {
      if (rootId === activeRootKey && pagePath.length === 0) return;
      setActiveRootId(rootId);
      setPagePath([]);
      resetPageSelection();
    },
    [activeRootKey, pagePath.length, resetPageSelection],
  );

  const focusPrimaryChain = useCallback((id: string): string[] => {
    const byId = new Map(nodesRef.current.map((node) => [node.id, node]));
    const chain: string[] = [];
    const seen = new Set<string>();
    let current = byId.get(id);
    while (current && !seen.has(current.id)) {
      chain.push(current.id);
      seen.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return chain.reverse();
  }, []);

  const ensureNodeOnPage = useCallback(
    (id: string): boolean => {
      const node = nodesRef.current.find((entry) => entry.id === id);
      if (!node) return false;
      const root = node.parentId === null ? node : rootOf(nodesRef.current, id);
      if (!root) return false;
      if (root.id !== activeRootKey) {
        setActiveRootId(root.id);
        setPagePath([]);
        return true;
      }
      if (layout.nodes.some((item) => item.node.id === id)) return true;
      // Shared descendants are always expanded inside their shared block. Focus
      // the nearest ordinary ancestor so that block is guaranteed on the page.
      let anchor = node;
      while (anchor.extraParentIds?.length && anchor.parentId) {
        const parent = nodesRef.current.find((entry) => entry.id === anchor.parentId);
        if (!parent) break;
        anchor = parent;
      }
      // For an ordinary hidden node, focus its parent: the parent page always
      // opens all direct children, so the selected node is visible in context.
      if (anchor === node && node.parentId && node.parentId !== activeRootKey) {
        const parent = nodesRef.current.find((entry) => entry.id === node.parentId);
        if (parent) anchor = parent;
      }
      if (anchor.parentId === null) {
        setPagePath([]);
        return true;
      }
      setPagePath([anchor.id]);
      return true;
    },
    [activeRootKey, layout.nodes],
  );

  const enterNodePage = useCallback(
    (id: string) => {
      // The UX allows exactly one focused subpage below a root page.
      if (pagePath.length > 0) return;
      const node = nodesRef.current.find((entry) => entry.id === id);
      if (!node || node.parentId === null) return;
      const chain = focusPrimaryChain(id);
      if (chain[0] !== activeRootKey || chain.length < 2) return;
      setPagePath([id]);
      resetPageSelection();
    },
    [activeRootKey, focusPrimaryChain, pagePath.length, resetPageSelection],
  );

  const goBackPage = useCallback(() => {
    if (pagePath.length === 0) return;
    setPagePath((current) => current.slice(0, -1));
    resetPageSelection();
  }, [pagePath.length, resetPageSelection]);

  useEffect(() => {
    if (roots.length === 0) {
      if (activeRootId) setActiveRootId(null);
      if (pagePath.length > 0) setPagePath([]);
      return;
    }
    if (!roots.some((root) => root.id === activeRootId)) {
      setActiveRootId(roots[0].id);
      setPagePath([]);
      return;
    }
    if (!layout.large && pagePath.length > 0) {
      setPagePath([]);
      return;
    }
    const expectedFocus = pagePath[pagePath.length - 1];
    if (expectedFocus && layout.focusId !== expectedFocus) {
      setPagePath([]);
    }
  }, [activeRootId, layout.focusId, layout.focusPath, layout.large, pagePath, roots]);

  const siblingNodes = selected ? nodes.filter((node) => node.parentId === selected.parentId) : [];
  const siblingIndex = selected ? siblingNodes.findIndex((node) => node.id === selected.id) : -1;
  const canMoveSiblingUp = selected?.parentId !== null && siblingIndex > 0;
  const canMoveSiblingDown =
    selected?.parentId !== null && siblingIndex >= 0 && siblingIndex < siblingNodes.length - 1;
  const selectedNode = layout.nodes.find((entry) => entry.node.id === selectedId) ?? null;
  const groupSelection = groupIds.filter((id) => nodes.some((node) => node.id === id));
  const isGroupSelection = groupSelection.length >= 2;
  const selectedNodeRef = useRef<PositionedNode | null>(null);
  selectedNodeRef.current = selectedNode;
  const groupSelectionRef = useRef<string[]>([]);
  groupSelectionRef.current = groupSelection;
  const layoutNodesRef = useRef<PositionedNode[]>([]);
  layoutNodesRef.current = layout.nodes;
  const floatingMenuRef = useRef<HTMLDivElement>(null);
  const nodeClipboardRef = useRef<NodeClipboardPayload | null>(null);

  const pushUndo = useCallback(() => {
    undoRef.current = nodesRef.current;
  }, []);

  const selectNode = useCallback(
    (id: string, additive: boolean) => {
      if (locked) return;
      setEditingId(null);
      if (!additive) {
        setGroupIds([]);
        setSelectedId(id);
        return;
      }
      const base = groupIds.length > 0 ? groupIds : selectedId ? [selectedId] : [];
      const exists = base.includes(id);
      const next = exists ? base.filter((entry) => entry !== id) : [...base, id];
      setGroupIds(next);
      setSelectedId(exists ? (next[next.length - 1] ?? id) : id);
    },
    [groupIds, locked, selectedId],
  );

  const addSharedChildren = useCallback(() => {
    if (locked || groupSelection.length < 2) return;
    const current = nodesRef.current;
    const parents = groupSelection.filter((id) => current.some((node) => node.id === id));
    if (parents.length < 2) return;
    const byId = new Map(current.map((node) => [node.id, node]));
    if (parents.some((id) => byId.get(id)?.parentId === null)) {
      toast.push(
        t(
          'Root nodes cannot be the direct parent of a shared node.',
          '根节点不能作为共子节点的直接父节点。',
        ),
        'error',
      );
      return;
    }
    const currentShared = classifyMindMapSharedNodes(current);
    const hasTertiaryAncestor = (id: string): boolean => {
      const seen = new Set<string>();
      const stack = [id];
      while (stack.length > 0) {
        const currentId = stack.pop()!;
        if (seen.has(currentId)) continue;
        seen.add(currentId);
        if (currentShared.get(currentId)?.tertiaryOf) return true;
        const node = byId.get(currentId);
        if (!node) continue;
        if (node.parentId) stack.push(node.parentId);
        for (const parentId of node.extraParentIds ?? []) stack.push(parentId);
      }
      return false;
    };
    if (parents.some((id) => hasTertiaryAncestor(id))) {
      toast.push(
        t(
          'A tertiary shared ancestor prevents creating another shared node.',
          '祖先包含三级共子节点，不能新建共子节点。',
        ),
        'error',
      );
      return;
    }
    const primary = current.find((node) => node.id === parents[parents.length - 1]);
    if (!primary) return;
    const root = primary.parentId === null ? primary : rootOf(current, primary.id);
    if (!root) return;
    pushUndo();
    const newId = uid();
    const shared: MindMapNode = {
      id: newId,
      parentId: primary.id,
      rootId: root.id,
      text: t('New idea', '新想法'),
      extraParentIds: parents.filter((id) => id !== primary.id),
    };
    setNodes((list) => [
      ...list.map((node) => (node.id === primary.id ? { ...node, collapsed: false } : node)),
      shared,
    ]);
    setGroupIds([]);
    setSelectedId(newId);
    setEditingId(newId);
  }, [groupSelection, locked, pushUndo, toast]);

  const deleteGroup = useCallback(() => {
    if (locked || groupSelection.length < 2) return;
    pushUndo();
    const current = nodesRef.current;
    const doomed = new Set<string>();
    for (const id of groupSelection) {
      for (const descendant of descendantsOf(current, id)) doomed.add(descendant);
    }
    setNodes((list) => list.filter((node) => !doomed.has(node.id)));
    setGroupIds([]);
    setSelectedId(null);
    setEditingId(null);
  }, [groupSelection, locked, pushUndo]);

  const undo = useCallback(() => {
    const previous = undoRef.current;
    if (locked || !previous) return;
    undoRef.current = null;
    setNodes(previous);
    setEditingId(null);
    setGroupIds([]);
    setSelectedId((current) =>
      current && previous.some((node) => node.id === current) ? current : null,
    );
  }, [locked]);

  useEffect(() => {
    if (!rootMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-root-menu]')) {
        setRootMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRootMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [rootMenuOpen]);

  const updateRootMenuPosition = useCallback(() => {
    const trigger = rootMenuButtonRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(window.innerWidth * 0.78, 288);
    setRootMenuPosition({
      left: Math.max(
        12,
        Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2),
      ),
      top: rect.bottom + 8,
    });
  }, []);

  useLayoutEffect(() => {
    if (rootMenuOpen) {
      updateRootMenuPosition();
    } else {
      setRootMenuPosition(null);
    }
  }, [rootMenuOpen, updateRootMenuPosition]);

  useEffect(() => {
    if (!rootMenuOpen) return;
    const onResize = () => updateRootMenuPosition();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [rootMenuOpen, updateRootMenuPosition]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-settings]')) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-export]')) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const positionFloatingMenu = useCallback(() => {
    const menu = floatingMenuRef.current;
    const shell = shellRef.current;
    const node = selectedNodeRef.current;
    if (!menu || !shell) return;
    const viewport = viewportRef.current;
    const menuWidth = menu.offsetWidth || 148;
    const menuHeight = menu.offsetHeight || 200;
    const padding = 12;
    const gap = 10;

    let left: number;
    let right: number;
    let top: number;
    let bottom: number;
    const selectedGroup = groupSelectionRef.current;
    if (selectedGroup.length >= 2) {
      const grouped = layoutNodesRef.current.filter((entry) =>
        selectedGroup.includes(entry.node.id),
      );
      if (grouped.length < 2) return;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const entry of grouped) {
        minX = Math.min(minX, entry.x - entry.width / 2);
        maxX = Math.max(maxX, entry.x + entry.width / 2);
        minY = Math.min(minY, entry.y - entry.height / 2);
        maxY = Math.max(maxY, entry.y + entry.height / 2);
      }
      left = viewport.x + minX * viewport.z;
      right = viewport.x + maxX * viewport.z;
      top = viewport.y + minY * viewport.z;
      bottom = viewport.y + maxY * viewport.z;
    } else {
      if (!node) return;
      left = viewport.x + (node.x - node.width / 2) * viewport.z;
      right = viewport.x + (node.x + node.width / 2) * viewport.z;
      top = viewport.y + (node.y - node.height / 2) * viewport.z;
      bottom = viewport.y + (node.y + node.height / 2) * viewport.z;
    }

    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;
    const clampX = (value: number) =>
      clamp(value, padding, Math.max(padding, shell.clientWidth - menuWidth - padding));
    const clampY = (value: number) =>
      clamp(value, 72, Math.max(72, shell.clientHeight - menuHeight - padding));

    // Prefer the outside of the branch, then choose a free side if the
    // menu would cover a neighbouring node. Keep the selected card clear.
    const candidates: { x: number; y: number }[] = [];
    const rightLeft = right + gap;
    const leftLeft = left - gap - menuWidth;
    const sideTop = clampY(centerY - menuHeight / 2);
    if (rightLeft + menuWidth <= shell.clientWidth - padding)
      candidates.push({ x: rightLeft, y: sideTop });
    if (leftLeft >= padding) candidates.push({ x: leftLeft, y: sideTop });
    if (node && node.x < 0) candidates.reverse();
    const aligned = clampX(centerX - menuWidth / 2);
    if (top - gap - menuHeight >= 72) candidates.push({ x: aligned, y: top - gap - menuHeight });
    if (!candidates.length || bottom + gap + menuHeight <= shell.clientHeight - padding) {
      candidates.push({ x: aligned, y: clampY(bottom + gap) });
    }
    let best = candidates[0];
    let leastOverlap = Infinity;
    for (const candidate of candidates) {
      let overlap = 0;
      for (const item of layoutNodesRef.current) {
        const x = viewport.x + (item.x - item.width / 2) * viewport.z;
        const y = viewport.y + (item.y - item.height / 2) * viewport.z;
        const w =
          Math.min(x + item.width * viewport.z, candidate.x + menuWidth) - Math.max(x, candidate.x);
        const h =
          Math.min(y + item.height * viewport.z, candidate.y + menuHeight) -
          Math.max(y, candidate.y);
        if (w > 0 && h > 0) overlap += w * h;
      }
      if (overlap < leastOverlap) {
        leastOverlap = overlap;
        best = candidate;
      }
      if (!overlap) break;
    }
    menu.style.left = `${best.x}px`;
    menu.style.top = `${best.y}px`;
  }, []);

  const applyViewport = useCallback(
    (next: { x: number; y: number; z: number }) => {
      const previousViewport = viewportRef.current;
      const viewportChanged =
        previousViewport.x !== next.x ||
        previousViewport.y !== next.y ||
        previousViewport.z !== next.z;
      viewportRef.current = next;
      const shell = shellRef.current;
      if (shell) {
        const hidePattern = next.z < 0.8;
        const minimal = next.z < 0.4;
        if (shell.classList.contains('mm-hide-pattern') !== hidePattern) {
          shell.classList.toggle('mm-hide-pattern', hidePattern);
        }
        if (shell.classList.contains('mm-minimal-zoom') !== minimal) {
          shell.classList.toggle('mm-minimal-zoom', minimal);
        }
        if (minimalZoomRef.current !== minimal) {
          minimalZoomRef.current = minimal;
          setMinimalZoom(minimal);
        }
      }
      if (worldRef.current) {
        if (zoomMode === 'transform') {
          worldRef.current.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.z})`;
          worldRef.current.style.willChange = 'transform';
          if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
          rasterTimerRef.current = window.setTimeout(() => {
            const world = worldRef.current;
            if (world) world.style.willChange = 'auto';
            rasterTimerRef.current = 0;
          }, 180);
        } else {
          worldRef.current.style.transform = `translate(${next.x}px, ${next.y}px)`;
          worldRef.current.style.willChange = 'auto';
          if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
          rasterTimerRef.current = 0;
        }
      }
      if (zoomLayerRef.current) {
        zoomLayerRef.current.style.zoom = zoomMode === 'css-zoom' ? String(next.z) : '1';
      }
      if (zoomLabelRef.current) {
        zoomLabelRef.current.textContent = `${Math.round(next.z * 100)}%`;
      }
      if (viewportChanged) requestSave({ delayMs: 450 });
      positionFloatingMenu();
    },
    [positionFloatingMenu, requestSave, zoomMode],
  );

  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_MODE_KEY, zoomMode);
    } catch {
      /* storage unavailable */
    }
    applyViewport(viewportRef.current);
  }, [applyViewport, zoomMode]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      /* storage unavailable */
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'canvas' || !minimalZoom) return;
    setEditingId(null);
    setGroupIds([]);
    setSelectedId(null);
    setNodeMenuOpen(false);
    setSettingsOpen(false);
    setExportOpen(false);
  }, [minimalZoom, viewMode]);

  const cancelViewportAnimation = useCallback(() => {
    if (viewportAnimationRef.current) {
      window.cancelAnimationFrame(viewportAnimationRef.current);
      viewportAnimationRef.current = 0;
    }
  }, []);

  const toggleViewMode = useCallback(() => {
    setViewMode((current) => (current === 'canvas' ? 'outline' : 'canvas'));
    setEditingId(null);
    setGroupIds([]);
    setNodeMenuOpen(false);
    setSettingsOpen(false);
    setExportOpen(false);
    cancelViewportAnimation();
  }, [cancelViewportAnimation]);

  const animateViewport = useCallback(
    (target: { x: number; y: number; z: number }, duration = 380) => {
      cancelViewportAnimation();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        applyViewport(target);
        return;
      }
      const start = viewportRef.current;
      const startTime = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        applyViewport({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          z: start.z + (target.z - start.z) * eased,
        });
        if (progress < 1) {
          viewportAnimationRef.current = window.requestAnimationFrame(step);
        } else {
          viewportAnimationRef.current = 0;
        }
      };
      viewportAnimationRef.current = window.requestAnimationFrame(step);
    },
    [applyViewport, cancelViewportAnimation],
  );

  const focusNode = useCallback(
    (id: string) => {
      const positioned = layout.nodes.find((entry) => entry.node.id === id);
      const shell = shellRef.current;
      if (!positioned || !shell) return;
      const zoom = viewportRef.current.z < 0.4 ? 0.6 : viewportRef.current.z;
      cancelViewportAnimation();
      animateViewport({
        z: zoom,
        x: shell.clientWidth / 2 - positioned.x * zoom,
        y: shell.clientHeight / 2 - positioned.y * zoom,
      });
      setGroupIds([]);
      setSelectedId(null);
      setEditingId(null);
      setNodeMenuOpen(false);
    },
    [animateViewport, cancelViewportAnimation, layout.nodes],
  );

  const ensureNodeVisibleForEditing = useCallback(
    (id: string) => {
      const positioned = layout.nodes.find((entry) => entry.node.id === id);
      const shell = shellRef.current;
      if (!positioned || !shell) return;
      const viewport = viewportRef.current;
      const marginX = 56;
      const marginTop = 104;
      const marginBottom = 120;
      const left = viewport.x + (positioned.x - positioned.width / 2) * viewport.z;
      const right = viewport.x + (positioned.x + positioned.width / 2) * viewport.z;
      const top = viewport.y + (positioned.y - positioned.height / 2) * viewport.z;
      const bottom = viewport.y + (positioned.y + positioned.height / 2) * viewport.z;
      let dx = 0;
      let dy = 0;
      if (right - left > shell.clientWidth - marginX * 2) {
        dx = shell.clientWidth / 2 - (left + right) / 2;
      } else if (left < marginX) {
        dx = marginX - left;
      } else if (right > shell.clientWidth - marginX) {
        dx = shell.clientWidth - marginX - right;
      }
      if (bottom - top > shell.clientHeight - marginTop - marginBottom) {
        dy = shell.clientHeight / 2 - (top + bottom) / 2;
      } else if (top < marginTop) {
        dy = marginTop - top;
      } else if (bottom > shell.clientHeight - marginBottom) {
        dy = shell.clientHeight - marginBottom - bottom;
      }
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        cancelViewportAnimation();
        applyViewport({
          x: viewport.x + dx,
          y: viewport.y + dy,
          z: viewport.z,
        });
      }
    },
    [applyViewport, cancelViewportAnimation, layout.nodes],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      cancelViewportAnimation();
      const shell = shellRef.current;
      if (!shell) return;
      const rect = shell.getBoundingClientRect();
      const current = viewportRef.current;
      const nextZoom = clamp(current.z * factor, 0.05, 2.2);
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const worldX = (localX - current.x) / current.z;
      const worldY = (localY - current.y) / current.z;
      applyViewport({
        z: nextZoom,
        x: localX - worldX * nextZoom,
        y: localY - worldY * nextZoom,
      });
    },
    [applyViewport, cancelViewportAnimation],
  );

  const lastFit = useRef<{ x: number; y: number; z: number } | null>(null);
  const fitLayout = useCallback(
    (
      nextLayout: {
        bounds: { minX: number; minY: number; maxX: number; maxY: number };
        nodes: unknown[];
      },
      minimumZoom = 0.05,
      animate = true,
    ) => {
      const shell = shellRef.current;
      if (!shell) return;
      if (nextLayout.nodes.length === 0) return;
      const width = shell.clientWidth;
      const height = shell.clientHeight;
      const { usableWidth, usableHeight, centerY: screenY } = canvasArea(width, height);
      const boundsWidth = Math.max(1, nextLayout.bounds.maxX - nextLayout.bounds.minX);
      const boundsHeight = Math.max(1, nextLayout.bounds.maxY - nextLayout.bounds.minY);
      const zoom = clamp(
        Math.min(usableWidth / boundsWidth, usableHeight / boundsHeight),
        minimumZoom,
        0.92,
      );
      const centerX = (nextLayout.bounds.minX + nextLayout.bounds.maxX) / 2;
      const centerY = (nextLayout.bounds.minY + nextLayout.bounds.maxY) / 2;
      const target = { z: zoom, x: width / 2 - centerX * zoom, y: screenY - centerY * zoom };
      lastFit.current = target;
      if (animate) animateViewport(target);
      else {
        cancelViewportAnimation();
        applyViewport(target);
      }
    },
    [animateViewport, applyViewport, cancelViewportAnimation],
  );

  // Each root is its own page now, and entered nodes open a focused
  // subpage. Fit the page whenever its page key changes; panning and editing
  // on the same page never reset the camera.
  const pageKey = activeRootKey
    ? `${direction}|${aspect < 1 ? 'portrait' : 'wide'}|${activeRootKey}|${layout.focusPath.join('>')}|${layout.large ? 'large' : 'all'}`
    : '';
  const pageViewportsRef = useRef(new Map<string, { x: number; y: number; z: number }>());
  const previousPageKeyRef = useRef('');

  useLayoutEffect(() => {
    const previous = previousPageKeyRef.current;
    if (previous === pageKey) return;
    if (previous) pageViewportsRef.current.set(previous, viewportRef.current);
    previousPageKeyRef.current = pageKey;
    const saved = pageViewportsRef.current.get(pageKey);
    if (saved) {
      applyViewport(saved);
    } else {
      fitLayout(layout, 0.05, false);
    }
  }, [applyViewport, fitLayout, layout, pageKey, canvasSize]);

  useLayoutEffect(() => {
    if (editingId && viewMode === 'canvas') ensureNodeVisibleForEditing(editingId);
  }, [editingId, ensureNodeVisibleForEditing, viewMode]);

  useEffect(() => {
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, []);

  useEffect(
    () => () => {
      cancelViewportAnimation();
      if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
    },
    [cancelViewportAnimation],
  );

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const pinchFrom = (
      fromClientX: number,
      fromClientY: number,
      toClientX: number,
      toClientY: number,
      factor: number,
    ) => {
      const rect = shell.getBoundingClientRect();
      const viewport = viewportRef.current;
      const fromX = fromClientX - rect.left;
      const fromY = fromClientY - rect.top;
      const worldX = (fromX - viewport.x) / viewport.z;
      const worldY = (fromY - viewport.y) / viewport.z;
      const nextZ = clamp(viewport.z * factor, 0.05, 2.2);
      cancelViewportAnimation();
      applyViewport({
        z: nextZ,
        x: toClientX - rect.left - worldX * nextZ,
        y: toClientY - rect.top - worldY * nextZ,
      });
    };

    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      // Menus have their own scrolling.
      if (target?.closest('[data-mm-ui]')) return;
      const scroller = target?.closest<HTMLElement>('[data-mm-scroll]');
      if (scroller && scroller.scrollHeight > scroller.clientHeight) return;
      const now = performance.now();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? shell.clientHeight : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const gestureActive = safariPinchRef.current?.active === true;

      // Safari gestures also emit ctrl-wheel events. Keep their horizontal
      // component as pan, but let the gesture own the scale.
      if (event.ctrlKey && gestureActive) {
        event.preventDefault();
        if (Math.abs(dx) > 0.01) {
          const current = viewportRef.current;
          applyViewport({ x: current.x - dx, y: current.y - dy, z: current.z });
        }
        return;
      }

      const trackpadLike = Math.abs(dx) > 0.4 || (Math.abs(dy) > 0 && Math.abs(dy) < 50);
      if (now - lastWheelAtRef.current > 180) {
        trackpadWheelRef.current = trackpadLike;
      } else if (trackpadLike) {
        trackpadWheelRef.current = true;
      }
      lastWheelAtRef.current = now;

      event.preventDefault();
      cancelViewportAnimation();

      if (event.ctrlKey) {
        trackpadWheelRef.current = true;
        const previous = pinchWheelRef.current;
        const continuous = previous && now - previous.at < 240;
        const factor = Math.exp(-event.deltaY * 0.01);
        pinchFrom(
          continuous ? previous.x : event.clientX,
          continuous ? previous.y : event.clientY,
          event.clientX,
          event.clientY,
          factor,
        );
        // Two-finger horizontal movement can accompany a pinch.
        if (Math.abs(dx) > 0.01) {
          const current = viewportRef.current;
          applyViewport({ x: current.x - dx, y: current.y, z: current.z });
        }
        pinchWheelRef.current = { x: event.clientX, y: event.clientY, at: now };
        return;
      }

      if (IS_SAFARI || trackpadWheelRef.current) {
        const current = viewportRef.current;
        applyViewport({
          x: current.x - dx,
          y: current.y - dy,
          z: current.z,
        });
        return;
      }

      const factor = Math.exp(-event.deltaY * 0.0015);
      zoomAt(event.clientX, event.clientY, factor);
    };

    const gestureTarget = (event: Event): HTMLElement | null =>
      event.target instanceof HTMLElement ? event.target : null;
    const onGestureStart = (event: Event) => {
      if (gestureTarget(event)?.closest('[data-mm-ui]')) return;
      event.preventDefault();
      const gesture = event as SafariGestureEvent;
      safariPinchRef.current = {
        active: true,
        scale: gesture.scale,
        clientX: gesture.clientX ?? shell.clientWidth / 2,
        clientY: gesture.clientY ?? shell.clientHeight / 2,
      };
    };
    const onGestureChange = (event: Event) => {
      const current = safariPinchRef.current;
      if (!current?.active) return;
      event.preventDefault();
      const gesture = event as SafariGestureEvent;
      const factor = gesture.scale / current.scale;
      const nextX = gesture.clientX ?? current.clientX;
      const nextY = gesture.clientY ?? current.clientY;
      pinchFrom(current.clientX, current.clientY, nextX, nextY, factor);
      current.scale = gesture.scale;
      current.clientX = nextX;
      current.clientY = nextY;
    };
    const onGestureEnd = (event: Event) => {
      event.preventDefault();
      safariPinchRef.current = null;
    };

    shell.addEventListener('wheel', onWheel, { passive: false });
    shell.addEventListener('gesturestart', onGestureStart, { passive: false });
    shell.addEventListener('gesturechange', onGestureChange, { passive: false });
    shell.addEventListener('gestureend', onGestureEnd, { passive: false });
    return () => {
      shell.removeEventListener('wheel', onWheel);
      shell.removeEventListener('gesturestart', onGestureStart);
      shell.removeEventListener('gesturechange', onGestureChange);
      shell.removeEventListener('gestureend', onGestureEnd);
    };
  }, [applyViewport, cancelViewportAnimation, zoomAt]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      };
      const previous = previousSizeRef.current;
      previousSizeRef.current = next;
      if (previous.width > 0 && previous.height > 0) {
        // Height alone changes when the on-screen keyboard opens. On a true
        // resize, refit only a camera that was still showing the overview.
        const viewport = viewportRef.current;
        if (next.width !== previous.width) {
          setCanvasSize(next);
          pageViewportsRef.current.clear();
          const fit = lastFit.current;
          if (fit && fit.z === viewport.z && fit.x === viewport.x && fit.y === viewport.y) {
            previousPageKeyRef.current = '';
            return;
          }
        }
        applyViewport({
          ...viewport,
          x: viewport.x + (next.width - previous.width) / 2,
          y: viewport.y + (next.height - previous.height) / 2,
        });
      }
    });
    observer.observe(shell);
    return () => observer.disconnect();
  }, [applyViewport]);

  const worldPointFromClient = useCallback((clientX: number, clientY: number) => {
    const shell = shellRef.current;
    if (!shell) return { x: 0, y: 0 };
    const rect = shell.getBoundingClientRect();
    const viewport = viewportRef.current;
    return {
      x: (clientX - rect.left - viewport.x) / viewport.z,
      y: (clientY - rect.top - viewport.y) / viewport.z,
    };
  }, []);

  const viewportCenter = useCallback(() => {
    const shell = shellRef.current;
    if (!shell) return { x: 0, y: 0 };
    return worldPointFromClient(
      shell.getBoundingClientRect().left + shell.clientWidth / 2,
      shell.getBoundingClientRect().top + shell.clientHeight / 2,
    );
  }, [worldPointFromClient]);

  const updateNodeText = useCallback((id: string, text: string) => {
    setNodes((current) =>
      current.map((node) => (node.id === id ? { ...node, text: text.slice(0, 2000) } : node)),
    );
  }, []);

  const finishEditing = useCallback(() => {
    setEditingId(null);
  }, []);

  const addRoot = useCallback(
    (point?: { x: number; y: number }) => {
      if (locked) return;
      setGroupIds([]);
      const center = point ?? viewportCenter();
      pushUndo();
      const rootCount = nodesRef.current.filter((node) => node.parentId === null).length;
      const id = uid();
      const next: MindMapNode = {
        id,
        parentId: null,
        rootId: id,
        text: t('New root', '新根节点'),
        x: center.x + (point ? 0 : rootCount * 72),
        y: center.y + (point ? 0 : rootCount * 84),
        theme: rootCount % MINDMAP_THEMES.length,
      };
      setNodes((current) => [...current, next]);
      setActiveRootId(id);
      setPagePath([]);
      setSelectedId(id);
      setEditingId(id);
    },
    [locked, pushUndo, viewportCenter],
  );

  const addChild = useCallback(
    (parentId: string | null = selectedId) => {
      if (locked || !parentId) return;
      const parent = nodesRef.current.find((node) => node.id === parentId);
      if (!parent) return;
      setGroupIds([]);
      const root = parent.parentId === null ? parent : rootOf(nodesRef.current, parent.id);
      if (!root) return;
      pushUndo();
      const id = uid();
      const next: MindMapNode = {
        id,
        parentId: parent.id,
        rootId: root.id,
        text: t('New thought', '新想法'),
      };
      const existingNormalChildren = nodesRef.current.filter(
        (node) => node.parentId === parent.id && !(node.extraParentIds?.length ?? 0),
      ).length;
      setNodes((current) => [
        ...current.map((node) => (node.id === parent.id ? { ...node, collapsed: false } : node)),
        next,
      ]);
      if (
        layout.large &&
        pagePath.length === 0 &&
        parent.parentId !== null &&
        parent.id !== layout.focusId &&
        existingNormalChildren + 1 >= 2
      ) {
        // Adding the second child turns this node into an entry frontier on a
        // large tree page. Follow the new child into its focused page so it is
        // visible immediately after creation.
        setPagePath([parent.id]);
      }
      setSelectedId(id);
      setEditingId(id);
    },
    [layout.focusId, layout.large, locked, pagePath.length, pushUndo, selectedId],
  );

  const addSibling = useCallback(() => {
    if (locked) return;
    if (!selected) {
      addRoot();
      return;
    }
    if (selected.parentId === null) {
      addRoot();
    } else {
      addChild(selected.parentId);
    }
  }, [addChild, addRoot, locked, selected]);

  const moveSelectedSibling = useCallback(
    (direction: -1 | 1) => {
      if (locked || !selectedId) return;
      const current = nodesRef.current;
      const node = current.find((entry) => entry.id === selectedId);
      if (!node || node.parentId === null) return;
      const siblings = current.filter((entry) => entry.parentId === node.parentId);
      const index = siblings.findIndex((entry) => entry.id === node.id);
      const target = siblings[index + direction];
      if (!target) return;
      pushUndo();
      setNodes((list) => {
        const without = list.filter((entry) => entry.id !== node.id);
        const targetIndex = without.findIndex((entry) => entry.id === target.id);
        if (targetIndex < 0) return list;
        without.splice(direction < 0 ? targetIndex : targetIndex + 1, 0, node);
        return without;
      });
    },
    [locked, pushUndo, selectedId],
  );

  const toggleSelectedHighlight = useCallback(() => {
    if (locked || !selectedId) return;
    const current = nodesRef.current;
    const node = current.find((entry) => entry.id === selectedId);
    if (!node || node.parentId === null) return;
    pushUndo();
    setNodes((list) =>
      list.map((entry) => {
        if (entry.id !== selectedId) return entry;
        const next = { ...entry };
        if (next.highlighted) delete next.highlighted;
        else next.highlighted = true;
        return next;
      }),
    );
  }, [locked, pushUndo, selectedId]);

  const copySelectedNode = useCallback(async () => {
    if (locked || !selectedId) return;
    const current = nodesRef.current;
    const node = current.find((entry) => entry.id === selectedId);
    if (!node) return;
    setGroupIds([]);
    setNodeMenuOpen(false);

    // A root can't be placed on the clipboard as a child. Copying a root
    // duplicates the complete root subtree in-place instead.
    if (node.parentId === null) {
      const payload = buildNodeClipboardPayload(current, node.id);
      if (!payload) return;
      const rootY = Math.max(
        0,
        ...current.filter((entry) => entry.parentId === null).map((entry) => entry.y ?? 0),
      );
      const result = materializeClipboardPayload(payload, null, node.id, {
        x: node.x ?? 0,
        y: rootY + 84,
      });
      pushUndo();
      setNodes((list) => [...list, ...result.nodes]);
      setActiveRootId(result.newRootId);
      setPagePath([]);
      setSelectedId(result.newRootId);
      setEditingId(null);
      toast.push(t('Root duplicated.', '已复制根节点（生成副本）。'), 'success');
      return;
    }

    const payload = buildNodeClipboardPayload(current, node.id);
    if (!payload) return;
    nodeClipboardRef.current = payload;
    const copied = await writeTextToClipboard(JSON.stringify(payload, null, 2));
    toast.push(
      copied
        ? t('Node JSON copied.', '节点 JSON 已复制到剪贴板。')
        : t(
            'Could not write to the system clipboard; paste still works inside this tab.',
            '无法写入系统剪贴板，但仍可在当前页面内粘贴。',
          ),
      copied ? 'success' : 'error',
    );
  }, [locked, pushUndo, selectedId, toast]);

  const pasteNode = useCallback(async () => {
    if (locked || !selectedId) return;
    const current = nodesRef.current;
    const parent = current.find((entry) => entry.id === selectedId);
    if (!parent) return;
    const destinationRoot = rootOf(current, parent.id);
    if (!destinationRoot) return;

    let payload = nodeClipboardRef.current;
    const clipboardText = await readTextFromClipboard();
    if (clipboardText !== null && clipboardText.trim()) {
      let parsed: NodeClipboardPayload | null;
      try {
        parsed = parseNodeClipboard(JSON.parse(clipboardText));
      } catch {
        parsed = null;
      }
      if (!parsed) {
        toast.push(
          t('Clipboard does not contain a mind map node.', '剪贴板中没有有效的节点 JSON。'),
          'error',
        );
        return;
      }
      payload = parsed;
    }
    if (!payload) {
      toast.push(t('Copy a node first.', '请先复制一个节点。'), 'error');
      return;
    }

    const sourceRoot = payload.nodes.find((node) => node.id === payload.rootId);
    if (!sourceRoot || sourceRoot.parentId === null) {
      toast.push(
        t('Root nodes cannot be pasted as children.', '根节点不能粘贴为子节点。'),
        'error',
      );
      return;
    }

    const result = materializeClipboardPayload(payload, parent, destinationRoot.id);
    pushUndo();
    setNodes((list) => [
      ...list.map((node) => (node.id === parent.id ? { ...node, collapsed: false } : node)),
      ...result.nodes,
    ]);
    setGroupIds([]);
    setNodeMenuOpen(false);
    setSelectedId(result.newRootId);
    setEditingId(null);
    toast.push(t('Node pasted as child.', '已粘贴为子节点。'), 'success');
  }, [locked, pushUndo, selectedId, toast]);

  const deleteSelected = useCallback(() => {
    if (locked || !selectedId) return;
    if (groupSelection.length >= 2) {
      deleteGroup();
      return;
    }
    pushUndo();
    setGroupIds([]);
    const doomed = descendantsOf(nodesRef.current, selectedId);
    setNodes((current) => current.filter((node) => !doomed.has(node.id)));
    setSelectedId(null);
    setEditingId(null);
  }, [deleteGroup, groupSelection.length, locked, pushUndo, selectedId]);

  const setRootTheme = useCallback(
    (rootId: string, theme: number) => {
      if (locked) return;
      pushUndo();
      setNodes((current) =>
        current.map((node) => (node.id === rootId ? { ...node, theme } : node)),
      );
    },
    [locked, pushUndo],
  );

  const startEditing = useCallback(
    (id: string | null = selectedId) => {
      if (locked || !id) return;
      ensureNodeOnPage(id);
      ensureNodeVisibleForEditing(id);
      pushUndo();
      setGroupIds([]);
      setSelectedId(id);
      setEditingId(id);
      setNodeMenuOpen(false);
    },
    [ensureNodeOnPage, ensureNodeVisibleForEditing, locked, pushUndo, selectedId],
  );

  const commitTitleRename = useCallback(() => {
    if (locked || !renamingTitle) return;
    const clean = titleDraft.trim();
    setRenamingTitle(false);
    if (!clean || clean === fileState.name) return;
    // Optimistic: the new name is persisted immediately; a failure keeps the
    // name dirty so Retry (or Export JSON backup) works from the error banner.
    updateFile({ name: clean, autoName: false });
  }, [fileState.name, locked, renamingTitle, titleDraft, updateFile]);

  const handleBack = useCallback(async () => {
    const saved = await flush();
    if (saved) {
      onBack();
      return;
    }
    // Keep the editor open so pending edits are not silently lost; the error
    // banner offers Export JSON backup, Retry and Leave anyway.
    setLeaveBlocked(true);
  }, [flush, onBack]);

  const handleLeaveWithoutSaving = useCallback(() => {
    discardPending();
    onBack();
  }, [discardPending, onBack]);

  const toggleLock = useCallback(() => {
    const nextLocked = !locked;
    if (nextLocked) {
      setGroupIds([]);
      setSelectedId(null);
      setEditingId(null);
      setSettingsOpen(false);
      setRenamingTitle(false);
    }
    setLocked(nextLocked);
    updateFile({ locked: nextLocked });
  }, [locked, updateFile]);

  const exportMap = useCallback(() => {
    exportMindMap({
      app: 'cantstop-mindmap',
      version: 1,
      savedAt: new Date().toISOString(),
      name: fileState.name,
      appearance: appearanceRef.current,
      viewport: viewportRef.current,
      nodes: nodesRef.current,
    });
    toast.push(t('Mind map exported.', '思维导图已导出。'), 'success');
  }, [fileState.name, toast]);

  const exportName = useCallback(
    () => (fileState.name || 'mind-map').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'mind-map',
    [fileState.name],
  );

  const exportJson = useCallback(() => {
    exportMap();
    setExportOpen(false);
  }, [exportMap]);

  const exportWebp = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const image = await renderMindMapImage(
        layout,
        appearanceRef.current,
        resolvedTheme === 'dark',
      );
      downloadBlobFile(image.blob, exportName(), image.extension);
      toast.push(t('Image exported.', '图片已导出。'), 'success');
      setExportOpen(false);
    } catch {
      toast.push(t('Image export failed.', '图片导出失败。'), 'error');
    } finally {
      setExporting(false);
    }
  }, [exportName, exporting, layout, resolvedTheme, toast]);

  const exportPdf = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.create();
      const currentNodes = nodesRef.current;
      const fontFamily = canvasFontFamily(appearanceRef.current.font);
      const pageLayouts = currentNodes
        .filter((node) => node.parentId === null)
        .flatMap((root) => {
          const rootPage = layoutMindMapPage(currentNodes, {
            rootId: root.id,
            aspect,
            direction,
            fontFamily,
          });
          const entryIds = [...new Set(rootPage.entryIds)];
          return [
            rootPage,
            ...entryIds.map((entryId) =>
              layoutMindMapPage(currentNodes, {
                rootId: root.id,
                path: [entryId],
                aspect,
                direction,
                fontFamily,
              }),
            ),
          ];
        });

      const pageSizes = pageLayouts.map((pageLayout) => {
        const worldWidth = Math.max(
          1,
          pageLayout.bounds.maxX - pageLayout.bounds.minX + MINDMAP_IMAGE_PADDING * 2,
        );
        const worldHeight = Math.max(
          1,
          pageLayout.bounds.maxY - pageLayout.bounds.minY + MINDMAP_IMAGE_PADDING * 2,
        );
        return { pageLayout, worldWidth, worldHeight };
      });
      // Centre narrower layouts on a common page width without stretching them.
      const maxWorldWidth = Math.max(...pageSizes.map((page) => page.worldWidth));
      const maxWorldHeight = Math.max(...pageSizes.map((page) => page.worldHeight));
      const maxPoints = 14400;
      const commonScale = Math.min(
        1,
        maxPoints / (maxWorldWidth * 0.75),
        maxPoints / (maxWorldHeight * 0.75),
      );
      const pageWidth = maxWorldWidth * 0.75 * commonScale;

      for (const { pageLayout } of pageSizes) {
        const image = await renderMindMapImage(
          pageLayout,
          appearanceRef.current,
          resolvedTheme === 'dark',
          'png',
          { minWorldWidth: maxWorldWidth },
        );
        const embedded = await pdf.embedPng(await image.blob.arrayBuffer());
        const drawHeight = pageWidth * (image.height / image.width);
        const page = pdf.addPage([pageWidth, drawHeight]);
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: pageWidth,
          height: drawHeight,
        });
      }

      const bytes = await pdf.save();
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      downloadBlobFile(new Blob([buffer], { type: 'application/pdf' }), exportName(), 'pdf');
      toast.push(t('PDF exported with all root pages.', '已导出全部根节点页面 PDF。'), 'success');
      setExportOpen(false);
    } catch {
      toast.push(t('PDF export failed.', 'PDF 导出失败。'), 'error');
    } finally {
      setExporting(false);
    }
  }, [aspect, direction, exportName, exporting, resolvedTheme, toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (locked || viewMode !== 'canvas' || minimalZoom) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-mm-settings], [data-mm-export], [data-mm-root-menu]')) return;
      const editingField = target?.closest('input, textarea, select, [contenteditable="true"]');
      if (
        !editingField &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'z' &&
        !event.shiftKey
      ) {
        event.preventDefault();
        undo();
        return;
      }
      if (target?.closest('input, textarea, select, button, a, [contenteditable="true"]')) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        const key = event.key.toLowerCase();
        if (key === 'c' && selectedId) {
          event.preventDefault();
          void copySelectedNode();
          return;
        }
        if (key === 'v' && selectedId) {
          event.preventDefault();
          void pasteNode();
          return;
        }
      }
      if (event.altKey && !event.metaKey && !event.ctrlKey && selectedId) {
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          moveSelectedSibling(-1);
          return;
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          moveSelectedSibling(1);
          return;
        }
        if (event.code === 'KeyH' || event.key.toLowerCase() === 'h') {
          event.preventDefault();
          toggleSelectedHighlight();
          return;
        }
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        if (selectedId) addChild(selectedId);
        else addRoot();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        addSibling();
      } else if (event.key === 'F2') {
        event.preventDefault();
        startEditing();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        if (event.shiftKey && selectedId) deleteSelected();
      } else if (event.key === 'Escape') {
        if (!selectedId && pagePath.length > 0) {
          event.preventDefault();
          goBackPage();
          return;
        }
        setGroupIds([]);
        setEditingId(null);
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addChild,
    addRoot,
    addSibling,
    copySelectedNode,
    deleteSelected,
    goBackPage,
    locked,
    moveSelectedSibling,
    pagePath.length,
    pasteNode,
    selectedId,
    startEditing,
    minimalZoom,
    toggleSelectedHighlight,
    undo,
    viewMode,
  ]);

  useLayoutEffect(() => {
    positionFloatingMenu();
  }, [
    positionFloatingMenu,
    selectedId,
    editingId,
    locked,
    layout,
    groupIds,
    viewMode,
    nodeMenuOpen,
  ]);

  const onCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-mm-ui]') || target.closest('[data-mm-node]')) return;
    if (event.button !== 0) return;
    cancelViewportAnimation();
    setGroupIds([]);
    setSelectedId(null);
    setEditingId(null);
    setNodeMenuOpen(false);
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x: viewportRef.current.x,
      y: viewportRef.current.y,
    };
    event.currentTarget.style.cursor = 'grabbing';
  };

  const onCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    applyViewport({
      ...viewportRef.current,
      x: pan.x + event.clientX - pan.clientX,
      y: pan.y + event.clientY - pan.clientY,
    });
  };

  const endPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (panRef.current?.pointerId !== event.pointerId) return;
    panRef.current = null;
    event.currentTarget.style.cursor = 'grab';
  };

  const activeRootIndex = Math.max(
    0,
    rootSummary.findIndex((root) => root.id === activeRootSummary?.id),
  );
  const allPageCount = rootSummary.length;
  const activePageIndex = activeRootIndex;
  const crumbNodes = new Map(nodes.map((node) => [node.id, node]));
  const activeRootHue = themeHue(activeRootSummary?.theme ?? 0);
  const selectedNodes = new Set(groupIds.length ? groupIds : selectedId ? [selectedId] : []);
  const selectedPath = new Set<string>();
  if (selectedId && groupIds.length === 0) {
    let cursor = crumbNodes.get(selectedId);
    while (cursor?.parentId && !selectedPath.has(cursor.id)) {
      selectedPath.add(cursor.id);
      cursor = crumbNodes.get(cursor.parentId);
    }
  }

  return (
    <div
      ref={shellRef}
      className="mindmap-root fixed inset-0 z-0 touch-none overflow-hidden font-sans text-[rgb(var(--mm-ink))] outline-none [text-rendering:geometricPrecision]"
      style={{
        backgroundColor: canvasBackgroundColor(appearance.background, resolvedTheme === 'dark'),
        colorScheme: resolvedTheme,
      }}
      onPointerDown={onCanvasPointerDown}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('[data-mm-ui]') || target.closest('[data-mm-node]')) return;
        if (event.detail === 3) fitLayout(layout, 0.05);
      }}
      onContextMenu={(event) => {
        if (viewMode !== 'canvas') return;
        const target = event.target as HTMLElement | null;
        // Let the native spell-check/edit menu work while a node is being edited.
        if (target?.closest('textarea, input, [contenteditable="true"]')) return;
        event.preventDefault();
        if (target?.closest('[data-mm-ui]') || target?.closest('[data-mm-node]')) return;
        const shell = shellRef.current;
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        const viewport = viewportRef.current;
        const worldX = (event.clientX - rect.left - viewport.x) / viewport.z;
        const worldY = (event.clientY - rect.top - viewport.y) / viewport.z;
        cancelViewportAnimation();
        animateViewport({
          z: viewport.z,
          x: shell.clientWidth / 2 - worldX * viewport.z,
          y: shell.clientHeight / 2 - worldY * viewport.z,
        });
        setGroupIds([]);
        setSelectedId(null);
        setEditingId(null);
        setNodeMenuOpen(false);
      }}
    >
      <div
        ref={worldRef}
        className="mm-world absolute left-0 top-0 origin-top-left"
        style={{ transform: 'translate(0, 0) scale(1)' }}
      >
        <div
          ref={zoomLayerRef}
          className="absolute left-0 top-0 origin-top-left"
          style={{ zoom: 1 }}
        >
          <CanvasPattern pattern={appearance.pattern} dark={resolvedTheme === 'dark'} />

          <div key={pageKey} className="mm-page-layer absolute left-0 top-0">
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width="1"
              height="1"
              aria-hidden="true"
            >
              {layout.edges.map((edge) => {
                const connected =
                  selectedNodes.has(edge.from.node.id) ||
                  selectedNodes.has(edge.to.node.id) ||
                  selectedPath.has(edge.to.node.id);
                const { color, width } = edgeVisual(edge, resolvedTheme === 'dark', connected);
                return (
                  <path
                    key={edge.key}
                    data-mm-edge
                    data-mm-edge-from={edge.from.node.id}
                    data-mm-edge-to={edge.to.node.id}
                    d={edge.path}
                    fill="none"
                    stroke={color}
                    strokeWidth={width}
                    strokeLinecap="round"
                    strokeDasharray={edge.dotted ? '7 9' : undefined}
                  />
                );
              })}
            </svg>

            {layout.nodes.map((item) => (
              <NodeCard
                key={item.node.id}
                item={item}
                selected={selectedNodes.has(item.node.id)}
                editing={viewMode === 'canvas' && editingId === item.node.id}
                onSelect={(id, additive) => {
                  selectNode(id, additive);
                  setNodeMenuOpen(true);
                }}
                onEdit={(id) => {
                  if (locked) return;
                  ensureNodeVisibleForEditing(id);
                  setGroupIds([]);
                  setSelectedId(id);
                  setEditingId(id);
                }}
                onTextChange={updateNodeText}
                onCommitEdit={finishEditing}
                fontFamily={canvasFontFamily(appearance.font)}
                dark={resolvedTheme === 'dark'}
                locked={locked}
                minimalZoom={minimalZoom}
                onFocus={focusNode}
                onEnterPage={enterNodePage}
                onUndo={undo}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        data-mm-ui
        className="pointer-events-none absolute inset-x-0 top-0 z-40 flex flex-col items-start gap-0"
      >
        <div className="pointer-events-auto relative w-full">
          <div
            className={cn(
              GLASS,
              'relative flex min-h-12 w-full flex-nowrap items-center gap-1 p-1 pr-2 !border-x-0 !border-t-0 !shadow-none lg:gap-1.5 lg:px-3 lg:min-h-14',
            )}
            style={{ backgroundColor: browserTopColor }}
          >
            <button
              type="button"
              onClick={pagePath.length > 0 ? goBackPage : handleBack}
              aria-label={
                pagePath.length > 0
                  ? t('Back to root page', '返回根页面')
                  : t('Back to files', '返回文件列表')
              }
              title={
                pagePath.length > 0
                  ? t('Back to root page', '返回根页面')
                  : t('Back to files', '返回文件列表')
              }
              className="flex size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
            >
              <ArrowLeftIcon size={16} />
            </button>
            <div className="min-w-0 flex-1 lg:flex-none">
              <div className="flex min-w-0 items-center gap-1.5">
                {renamingTitle ? (
                  <input
                    autoFocus
                    value={titleDraft}
                    onChange={(event) => setTitleDraft(event.target.value)}
                    onBlur={commitTitleRename}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') commitTitleRename();
                      if (event.key === 'Escape') setRenamingTitle(false);
                    }}
                    maxLength={80}
                    aria-label={t('Rename file', '重命名文件')}
                    className="w-full min-w-0 rounded-md border border-[rgb(var(--mm-glass-border)/0.15)] bg-[rgb(var(--mm-glass-bg)/0.75)] px-1.5 py-0.5 text-[13px] font-semibold outline-none sm:w-[240px]"
                  />
                ) : (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      if (locked) return;
                      setTitleDraft(fileState.name);
                      setRenamingTitle(true);
                    }}
                    title={t('Click to rename', '点击重命名')}
                    aria-label={t(`Rename ${fileState.name}`, `重命名 ${fileState.name}`)}
                    className="max-w-full select-none truncate rounded-md px-1 py-0.5 text-left text-[13px] font-semibold tracking-[-0.01em] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] disabled:pointer-events-none disabled:opacity-60 lg:max-w-[20vw]"
                  >
                    {fileState.name}
                  </button>
                )}
              </div>
            </div>
            <MindMapSaveStatus state={saveState} className="ml-0.5 shrink-0" />
            <span
              className="mx-0.5 hidden h-5 w-px bg-[rgb(var(--mm-hover)/0.10)] lg:inline-block"
              aria-hidden="true"
            />
            <button
              type="button"
              data-mm-export
              onClick={() => {
                setExportOpen((current) => !current);
                setSettingsOpen(false);
              }}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              title={t('Export', '导出')}
              aria-label={t('Export', '导出')}
              className="relative flex size-8 shrink-0 lg:size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors after:absolute after:-inset-0.5 after:content-[''] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] max-lg:order-2"
            >
              <DownloadIcon size={16} />
            </button>
            <button
              type="button"
              onClick={toggleLock}
              aria-pressed={locked}
              title={locked ? t('Unlock editing', '解锁编辑') : t('Lock editing', '锁定编辑')}
              aria-label={locked ? t('Unlock editing', '解锁编辑') : t('Lock editing', '锁定编辑')}
              className={cn(
                "relative flex size-8 shrink-0 lg:size-9 items-center justify-center rounded-xl transition-colors after:absolute after:-inset-0.5 after:content-[''] max-lg:order-2",
                locked
                  ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                  : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
              )}
            >
              {locked ? <LockIcon size={16} /> : <UnlockIcon size={16} />}
            </button>
            <button
              type="button"
              data-mm-settings
              onClick={() => {
                setSettingsOpen((current) => !current);
                setExportOpen(false);
              }}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              aria-label={t(
                'Canvas settings, view, theme and file info',
                '画布设置、视图、主题与文件信息',
              )}
              title={t(
                'Canvas settings, view, theme and file info',
                '画布设置、视图、主题与文件信息',
              )}
              className={cn(
                "relative flex size-8 shrink-0 lg:size-9 items-center justify-center rounded-xl transition-colors after:absolute after:-inset-0.5 after:content-[''] max-lg:order-2",
                settingsOpen
                  ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                  : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
              )}
            >
              <MoreIcon />
            </button>
            <div className="hidden shrink-0 items-center gap-1 lg:flex">
              <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
              <MindMapThemeToggle theme={theme} onChange={onThemeChange} />
              <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
              <button
                type="button"
                onClick={toggleViewMode}
                aria-pressed={viewMode === 'outline'}
                aria-label={
                  viewMode === 'canvas'
                    ? t('Switch to outline view', '切换到大纲视图')
                    : t('Switch to canvas view', '切换到画布视图')
                }
                title={
                  viewMode === 'canvas'
                    ? t('Outline view', '大纲视图')
                    : t('Canvas view', '画布视图')
                }
                className={cn(
                  "relative flex h-9 gap-1.5 px-2 items-center justify-center rounded-xl transition-colors after:absolute after:-inset-0.5 after:content-['']",
                  viewMode === 'outline'
                    ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                    : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
                )}
              >
                {viewMode === 'canvas' ? (
                  <OutlineViewIcon size={16} />
                ) : (
                  <CanvasViewIcon size={16} />
                )}
                <span className="text-xs font-medium">
                  {viewMode === 'canvas' ? t('Outline', '大纲') : t('Canvas', '画布')}
                </span>
              </button>
            </div>
            <div
              data-mm-root-menu
              className="relative flex shrink-0 items-center gap-0.5 rounded-xl p-0.5 max-lg:order-1 lg:ml-auto lg:mr-14 lg:min-w-0 lg:shrink lg:gap-1"
            >
              <div className="hidden min-w-0 items-center gap-1.5 px-1.5 lg:flex">
                {layout.focusPath.length > 1 ? (
                  <button
                    type="button"
                    onClick={goBackPage}
                    data-mm-breadcrumb-root
                    title={t('Back to root page', '返回根页面')}
                    aria-label={t('Back to root page', '返回根页面')}
                    className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)]"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: `hsl(${activeRootHue} 46% 46%)` }}
                    />
                    <span className="max-w-[100px] truncate text-[13px] font-medium sm:max-w-[200px]">
                      {activeRootSummary?.text ?? t('Root page', '根节点页面')}
                    </span>
                  </button>
                ) : (
                  <span className="flex min-w-0 items-center gap-1.5 px-1 py-0.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: `hsl(${activeRootHue} 46% 46%)` }}
                    />
                    <span className="max-w-[100px] truncate text-[13px] font-medium sm:max-w-[200px]">
                      {activeRootSummary?.text ?? t('Root page', '根节点页面')}
                    </span>
                  </span>
                )}
                {layout.focusPath.length > 1 ? (
                  <>
                    <span className="shrink-0 text-[10px] text-[rgb(var(--mm-ink)/0.28)]">/</span>
                    <span className="max-w-[100px] truncate text-[12px] font-medium text-[rgb(var(--mm-ink)/0.78)] sm:max-w-[180px]">
                      {(
                        crumbNodes.get(layout.focusId)?.text.trim() || t('Untitled', '未命名')
                      ).split(/\n/)[0] || t('Untitled', '未命名')}
                    </span>
                  </>
                ) : null}
              </div>

              <span
                className="hidden h-4 w-px shrink-0 bg-[rgb(var(--mm-hover)/0.10)] lg:block"
                aria-hidden="true"
              />

              <button
                ref={rootMenuButtonRef}
                type="button"
                onClick={() => {
                  setRootMenuOpen((current) => !current);
                  setSettingsOpen(false);
                  setExportOpen(false);
                }}
                aria-expanded={rootMenuOpen}
                aria-haspopup="menu"
                aria-label={t('Pages', '页面')}
                title={t('Pages', '页面')}
                data-mm-root-title
                className="relative flex h-9 min-w-9 shrink-0 items-center justify-center gap-0.5 rounded-lg px-1 text-[rgb(var(--mm-ink)/0.55)] transition-colors after:absolute after:-inset-0.5 after:content-[''] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] lg:h-8 lg:gap-1 lg:px-1.5"
              >
                <span
                  className="size-2.5 shrink-0 rounded-full lg:hidden"
                  style={{ backgroundColor: `hsl(${activeRootHue} 46% 46%)` }}
                  aria-hidden="true"
                />
                <span className="hidden max-w-[50px] truncate text-[11px] font-medium text-[rgb(var(--mm-ink)/0.68)] min-[380px]:inline min-[420px]:max-w-[72px] min-[420px]:text-xs lg:hidden">
                  {activeRootSummary?.text ?? t('Root page', '根节点页面')}
                </span>
                <span className="font-mono text-[11px] text-[rgb(var(--mm-ink)/0.62)]">
                  {activePageIndex + 1}/{allPageCount}
                </span>
                <ChevronDownIcon
                  size={12}
                  className={cn('transition-transform', rootMenuOpen && 'rotate-180')}
                />
              </button>

              {rootMenuOpen && rootMenuPosition ? (
                <MindMapRootPagesMenu
                  roots={rootSummary}
                  activeRootId={activeRootSummary?.id ?? null}
                  position={rootMenuPosition}
                  locked={locked}
                  portalTarget={shellRef.current}
                  onSelect={(rootId) => {
                    selectRootPage(rootId);
                    setRootMenuOpen(false);
                  }}
                  onAddRoot={() => {
                    setRootMenuOpen(false);
                    addRoot();
                  }}
                />
              ) : null}
            </div>

            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setRootMenuOpen(false);
                addRoot();
              }}
              aria-label={t('Add root page', '添加根节点页面')}
              title={t('Add root page', '添加根节点页面')}
              className="absolute right-3 top-1/2 z-10 hidden size-9 -translate-y-1/2 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.55)] transition-colors after:absolute after:-inset-0.5 after:content-[''] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-30 lg:flex"
            >
              <PlusIcon size={14} />
            </button>
          </div>

          {exportOpen ? (
            <MindMapExportMenu
              exporting={exporting}
              onExportJson={exportJson}
              onExportImage={() => {
                void exportWebp();
              }}
              onExportPdf={() => {
                void exportPdf();
              }}
            />
          ) : null}

          {settingsOpen ? (
            <MindMapSettingsPanel
              file={fileState}
              nodes={nodes}
              appearance={appearance}
              locked={locked}
              direction={direction}
              onDirectionChange={setDirection}
              zoomMode={zoomMode}
              theme={theme}
              viewMode={viewMode}
              storage={storageInfo}
              onClose={() => setSettingsOpen(false)}
              setAppearance={setAppearance}
              setZoomMode={setZoomMode}
              onThemeChange={onThemeChange}
              onViewModeChange={setViewMode}
            />
          ) : null}
        </div>

        {saveError ? (
          <MindMapErrorBanner
            error={saveError}
            variant="overlay"
            onExportBackup={exportMap}
            onRetry={() => {
              void retrySave();
            }}
            retrying={retryingSave}
            onLeave={leaveBlocked ? handleLeaveWithoutSaving : undefined}
            leaveLabel={t('Leave without saving', '不保存并离开')}
          />
        ) : null}
      </div>

      {viewMode === 'outline' ? (
        <MindMapOutline
          nodes={nodes.filter((node) => node.rootId === activeRootKey)}
          locked={locked}
          selectedId={selectedId}
          editingId={editingId}
          fontFamily={canvasFontFamily(appearance.font)}
          onSelect={(id) => {
            setNodeMenuOpen(false);
            ensureNodeOnPage(id);
            if (locked) {
              setGroupIds([]);
              setSelectedId(id);
              return;
            }
            selectNode(id, false);
          }}
          onStartEdit={(id) => startEditing(id)}
          onTextChange={updateNodeText}
          onFinishEdit={finishEditing}
          onAddRoot={() => addRoot()}
          onAddChild={(id) => addChild(id)}
        />
      ) : null}

      {viewMode === 'canvas' &&
      !minimalZoom &&
      nodeMenuOpen &&
      selectedNode &&
      !editingId &&
      !locked ? (
        <MindMapNodeMenu
          menuRef={floatingMenuRef}
          selected={selected}
          isGroupSelection={isGroupSelection}
          locked={locked}
          canMoveSiblingUp={canMoveSiblingUp}
          canMoveSiblingDown={canMoveSiblingDown}
          onAddSharedChildren={addSharedChildren}
          onDeleteGroup={deleteGroup}
          onAddChild={() => addChild()}
          onAddSibling={addSibling}
          onMoveSelectedSibling={moveSelectedSibling}
          onCopySelectedNode={() => {
            void copySelectedNode();
          }}
          onPasteNode={() => {
            void pasteNode();
          }}
          onToggleSelectedHighlight={toggleSelectedHighlight}
          onDeleteSelected={deleteSelected}
          onSetRootTheme={setRootTheme}
        />
      ) : null}

      <MindMapZoomControls
        hidden={viewMode === 'outline'}
        zoomLabelRef={zoomLabelRef}
        onZoomOut={() => {
          const shell = shellRef.current;
          if (!shell) return;
          const rect = shell.getBoundingClientRect();
          zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.84);
        }}
        onZoomIn={() => {
          const shell = shellRef.current;
          if (!shell) return;
          const rect = shell.getBoundingClientRect();
          zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.18);
        }}
        onFit={() => fitLayout(layout, 0.05)}
      />

      {viewMode === 'canvas' && layout.nodes.length === 0 ? (
        <div
          data-mm-ui
          className={cn(
            GLASS,
            'pointer-events-auto absolute left-1/2 top-1/2 z-20 w-[min(88vw,340px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 text-center',
          )}
        >
          <p className="text-[13px] font-medium">{t('An empty canvas.', '空白画布。')}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-[rgb(var(--mm-ink)/0.50)]">
            {t(
              'Start with a root idea; branches grow automatically.',
              '从一个根节点开始，分支会自动生长。',
            )}
          </p>
          <button
            type="button"
            onClick={() => addRoot()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-3 py-2 text-[10px] font-semibold text-[rgb(var(--mm-glass-bg))]"
          >
            <PlusIcon size={13} />
            {t('Create root', '创建根节点')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function MindMapStudio() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const toast = useToast();
  const [loadPhase, setLoadPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<MindMapStorageError | null>(null);
  const [files, setFiles] = useState<MindMapFileSummary[]>([]);
  const filesRef = useRef(files);
  filesRef.current = files;
  const [initInfo, setInitInfo] = useState<MindMapStorageInitResult | null>(null);
  const [activeFile, setActiveFile] = useState<MindMapFileRecord | null>(null);
  const activeFileRef = useRef<MindMapFileRecord | null>(null);
  const [editRootOnOpen, setEditRootOnOpen] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const openingRef = useRef(false);
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [repairing, setRepairing] = useState(false);
  const [actionError, setActionError] = useState<MindMapOverviewActionError | null>(null);

  // The canvas implements its own zoom. Prevent the browser from zooming the
  // whole page (keyboard, trackpad pinch, Safari gesture events) underneath it.
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    const previousViewport = meta?.getAttribute('content') ?? null;
    meta?.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    );

    const prevent = (event: Event) => {
      event.preventDefault();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '_'].includes(event.key)) {
        event.preventDefault();
      }
    };

    window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('gesturestart', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('gesturechange', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('gestureend', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('gesturestart', prevent, { capture: true });
      window.removeEventListener('gesturechange', prevent, { capture: true });
      window.removeEventListener('gestureend', prevent, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      if (previousViewport === null) meta?.removeAttribute('content');
      else meta?.setAttribute('content', previousViewport);
    };
  }, []);

  const refreshFiles = useCallback(async () => {
    const list = await listMindMapFiles();
    setFiles(list);
  }, []);

  const refreshFilesSafelyRef = useRef<() => Promise<boolean>>(async () => false);
  const refreshFilesSafely = useCallback(async (): Promise<boolean> => {
    try {
      await refreshFiles();
      setActionError(null);
      return true;
    } catch (error) {
      setActionError({
        error: classifyStorageError(error),
        retry: () => {
          void refreshFilesSafelyRef.current();
        },
      });
      return false;
    }
  }, [refreshFiles]);
  refreshFilesSafelyRef.current = refreshFilesSafely;

  const runActionRef = useRef<(task: () => Promise<void>) => Promise<void>>(async () => {});
  const runAction = useCallback(async (task: () => Promise<void>) => {
    try {
      await task();
      setActionError(null);
    } catch (error) {
      setActionError({
        error: classifyStorageError(error),
        retry: () => {
          void runActionRef.current(task);
        },
      });
    }
  }, []);
  runActionRef.current = runAction;

  const loadInitial = useCallback(async () => {
    setLoadPhase('loading');
    setLoadError(null);
    try {
      const init = await initializeMindMapStorage();
      const list = await listMindMapFiles();
      setInitInfo(init);
      setFiles(list);
      setLoadPhase('ready');
    } catch (error) {
      setLoadError(classifyStorageError(error));
      setLoadPhase('error');
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleFileSaved = useCallback((record: MindMapFileRecord) => {
    // Keep the freshest saved snapshot for HMR remounts without re-rendering
    // the editor tree on every autosave.
    activeFileRef.current = record;
    const summary = summarizeMindMapFile(record);
    setFiles((current) =>
      [...current.filter((entry) => entry.id !== summary.id), summary].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
  }, []);

  const openFile = useCallback(
    async (id: string) => {
      if (openingRef.current) return;
      openingRef.current = true;
      setOpeningId(id);
      try {
        await runAction(async () => {
          const record = await loadMindMapFile(id);
          if (!record) {
            toast.push(
              t(
                'That map could not be found. Refreshing the list.',
                '找不到该导图，正在刷新列表。',
              ),
              'error',
            );
            await refreshFiles();
            return;
          }
          activeFileRef.current = record;
          setActiveFile(record);
          setEditRootOnOpen(false);
        });
      } finally {
        openingRef.current = false;
        setOpeningId(null);
      }
    },
    [refreshFiles, runAction, toast],
  );

  const createFile = useCallback(async () => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    try {
      await runAction(async () => {
        const record = await createMindMapFile();
        activeFileRef.current = record;
        setEditRootOnOpen(true);
        setActiveFile(record);
        void refreshFilesSafely();
      });
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }, [refreshFilesSafely, runAction]);

  const importFile = useCallback(
    async (file: File) => {
      let parsed: ReturnType<typeof parseMindMapImport>;
      try {
        parsed = parseMindMapImport(JSON.parse(await file.text()));
      } catch {
        parsed = null;
      }
      if (!parsed) {
        toast.push(t('That file is not a valid mind map.', '该文件不是有效的思维导图。'), 'error');
        return;
      }
      const result = parsed;
      const entries: MindMapImportFile[] =
        result.kind === 'backup' ? result.files : [{ document: result.document }];
      const runImport = async () => {
        try {
          await importMindMapEntries(entries);
        } catch (error) {
          setActionError({
            error: classifyStorageError(error),
            retry: () => {
              void runImport();
            },
          });
          return;
        }
        setActionError(null);
        toast.push(
          result.kind === 'backup'
            ? t(
                `Imported ${entries.length} ${entries.length === 1 ? 'map' : 'maps'}.`,
                `已导入 ${entries.length} 份导图。`,
              )
            : t('File imported.', '文件已导入。'),
          'success',
        );
        await refreshFilesSafely();
      };
      await runImport();
    },
    [refreshFilesSafely, toast],
  );

  const renameFile = useCallback(
    async (id: string, name: string): Promise<boolean> => {
      let saved = false;
      await runAction(async () => {
        const result = await renameMindMapFile(id, name);
        if (!result) return;
        saved = true;
        await refreshFiles();
      });
      return saved;
    },
    [refreshFiles, runAction],
  );

  const toggleFileLock = useCallback(
    async (id: string, locked: boolean): Promise<MindMapFileSummary | null> => {
      let result: MindMapFileSummary | null = null;
      await runAction(async () => {
        result = await setMindMapFileLocked(id, locked);
        if (result) await refreshFiles();
      });
      return result;
    },
    [refreshFiles, runAction],
  );

  const deleteFile = useCallback(
    async (id: string): Promise<boolean> => {
      let removed = false;
      await runAction(async () => {
        await deleteMindMapFile(id);
        removed = true;
        await refreshFiles();
      });
      return removed;
    },
    [refreshFiles, runAction],
  );

  const exportFile = useCallback(
    async (id: string) => {
      await runAction(async () => {
        const loaded = await loadMindMapFile(id);
        // Include the newest unload-journal snapshot when it is newer than the
        // committed document (recovery may have failed under quota).
        const pending = readMindMapPendingJournal();
        const record =
          pending &&
          pending.record.id === id &&
          (!loaded || pending.record.updatedAt > loaded.updatedAt)
            ? pending.record
            : loaded;
        if (!record) {
          toast.push(t('That map could not be loaded.', '无法加载该导图。'), 'error');
          return;
        }
        exportMindMap({
          app: 'cantstop-mindmap',
          version: 1,
          savedAt: new Date().toISOString(),
          name: record.name,
          appearance: record.appearance,
          viewport: record.viewport,
          nodes: record.nodes,
        });
        toast.push(t('File exported.', '文件已导出。'), 'success');
      });
    },
    [runAction, toast],
  );

  const exportBackup = useCallback(async () => {
    await runAction(async () => {
      const currentFiles = filesRef.current;
      const pending = readMindMapPendingJournal();
      if (currentFiles.length === 0 && !pending) {
        toast.push(t('No maps to export yet.', '还没有可导出的导图。'), 'info');
        return;
      }
      const loaded: MindMapFileRecord[] = [];
      let failed = 0;
      for (const summary of currentFiles) {
        try {
          const record = await loadMindMapFile(summary.id);
          if (record) loaded.push(record);
          else failed += 1;
        } catch {
          failed += 1;
        }
      }
      const records = mergePendingJournalRecord(loaded, pending);
      if (records.length === 0) {
        toast.push(t('Could not load any maps to export.', '无法加载任何导图用于导出。'), 'error');
        return;
      }
      exportMindMapBackup(records);
      toast.push(
        failed > 0
          ? t(
              `Exported ${records.length} maps (${failed} could not be loaded).`,
              `已导出 ${records.length} 份导图（${failed} 份无法加载）。`,
            )
          : t(`Exported ${records.length} maps.`, `已导出 ${records.length} 份导图。`),
        failed > 0 ? 'error' : 'success',
      );
    });
  }, [runAction, toast]);

  const retryRepair = useCallback(async () => {
    await runAction(async () => {
      setRepairing(true);
      try {
        const result = await repairMindMapIndex();
        const info = getMindMapStorageInfo();
        setInitInfo((current) =>
          current ? { ...current, repaired: result, warning: info.warning } : current,
        );
        await refreshFiles();
        toast.push(
          result.persisted
            ? t('Map index repaired.', '导图索引已修复。')
            : t('The map index could not be repaired yet.', '导图索引暂时无法修复。'),
          result.persisted ? 'success' : 'error',
        );
      } finally {
        setRepairing(false);
      }
    });
  }, [refreshFiles, runAction, toast]);

  const backToFiles = useCallback(() => {
    setActiveFile(null);
    activeFileRef.current = null;
    setEditRootOnOpen(false);
    setActionError(null);
    void refreshFilesSafely();
  }, [refreshFilesSafely]);

  const handleDismissError = useCallback(() => setActionError(null), []);
  const handleRetryError = useCallback(() => {
    actionError?.retry?.();
  }, [actionError]);

  if (loadPhase === 'loading') {
    return <MindMapLoadingState />;
  }

  if (loadPhase === 'error' && loadError) {
    return (
      <MindMapErrorScreen
        error={loadError}
        onRetry={() => {
          void loadInitial();
        }}
      />
    );
  }

  if (activeFile) {
    const fileForEditor =
      activeFileRef.current?.id === activeFile.id ? activeFileRef.current : activeFile;
    return (
      <MindMapEditor
        key={activeFile.id}
        file={fileForEditor}
        initialRootEdit={editRootOnOpen}
        onBack={backToFiles}
        onFileSaved={handleFileSaved}
        theme={theme}
        resolvedTheme={resolvedTheme}
        onThemeChange={setTheme}
      />
    );
  }

  return (
    <MindMapOverview
      files={files}
      initInfo={initInfo}
      openingId={openingId}
      creating={creating}
      repairing={repairing}
      error={actionError}
      onCreate={() => {
        void createFile();
      }}
      onOpen={(id) => {
        void openFile(id);
      }}
      onImport={importFile}
      onRename={renameFile}
      onToggleLock={toggleFileLock}
      onDelete={deleteFile}
      onExportFile={exportFile}
      onExportBackup={exportBackup}
      onRepair={retryRepair}
      onDismissError={handleDismissError}
      onRetryError={handleRetryError}
      theme={theme}
      onThemeChange={setTheme}
    />
  );
}
