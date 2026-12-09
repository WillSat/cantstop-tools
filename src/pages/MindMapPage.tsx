import { MindMapStudio } from '../components/mindmap/MindMapStudio';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';

export function MindMapPage() {
  usePageMeta(
    t('Mind Map · Cantstop Tools', '思维导图 · Cantstop Tools'),
    t(
      'A page-per-root mind map. Small trees open in full, large trees expand single-child chains and open one focused branch page, with cross-tree shared nodes on their own page. Everything stays local.',
      '每个根节点独立成页的思维导图。小树整页展开，大树自动展开单链并可进入一个聚焦分支子页面，跨树共子节点集中在独立页面。所有数据仅保存在本地。',
    ),
  );

  return <MindMapStudio />;
}
