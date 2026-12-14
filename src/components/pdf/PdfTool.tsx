import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { PdfGuide } from './PdfGuide';
import { PdfPagesPanel } from './PdfPagesPanel';
import { PdfImagesPanel } from './PdfImagesPanel';
import { PdfProtectPanel } from './PdfProtectPanel';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

type PdfTab = 'pages' | 'images' | 'protect';

const TABS: { id: PdfTab; label: readonly [string, string] }[] = [
  { id: 'pages', label: ['Pages & metadata', '页面与元数据'] },
  { id: 'images', label: ['Images', '图片互转'] },
  { id: 'protect', label: ['Protect', '加解密'] },
];

export function PdfTool() {
  const [active, setActive] = useState<PdfTab>('pages');

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex];
    setActive(next.id);
    document.getElementById(`pdf-tab-${next.id}`)?.focus();
  };

  return (
    <>
      <div
        role="tablist"
        aria-label={t('PDF tools', 'PDF 工具')}
        className="flex w-full flex-wrap gap-1 rounded-2xl border border-line bg-surface/70 p-1 sm:w-fit"
      >
        {TABS.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`pdf-tab-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            aria-selected={active === tab.id}
            aria-controls={`pdf-panel-${tab.id}`}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            className={cn(
              'min-h-9 flex-1 basis-auto whitespace-nowrap rounded-xl px-3 py-1.5 text-[12px] font-medium leading-tight transition-colors duration-200 sm:flex-none sm:px-4',
              active === tab.id ? 'bg-ink text-paper' : 'text-muted hover:bg-sunken hover:text-ink',
            )}
          >
            {t(...tab.label)}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <div
          role="tabpanel"
          id="pdf-panel-pages"
          aria-labelledby="pdf-tab-pages"
          tabIndex={0}
          hidden={active !== 'pages'}
        >
          <PdfPagesPanel />
        </div>
        <div
          role="tabpanel"
          id="pdf-panel-images"
          aria-labelledby="pdf-tab-images"
          tabIndex={0}
          hidden={active !== 'images'}
        >
          <PdfImagesPanel />
        </div>
        <div
          role="tabpanel"
          id="pdf-panel-protect"
          aria-labelledby="pdf-tab-protect"
          tabIndex={0}
          hidden={active !== 'protect'}
        >
          <PdfProtectPanel />
        </div>
      </div>

      <PdfGuide active={active} />
    </>
  );
}
