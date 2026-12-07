import { MindMapStudio } from '../components/mindmap/MindMapStudio';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';

export function MindMapPage() {
  usePageMeta(
    t('Mind Map · Cantstop Tools', '思维导图 · Cantstop Tools'),
    t(
      'A full-screen infinite canvas for branching ideas. Manage multiple local maps, create movable roots, add themed branches, autosave locally, and import or export as JSON.',
      '全屏无限画布梳理想法，支持多个本地文件、可自由移动的根节点、自动生长的主题分支、本地自动保存，以及 JSON 导入导出。',
    ),
  );

  return <MindMapStudio />;
}
