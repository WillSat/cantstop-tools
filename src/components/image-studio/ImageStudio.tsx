import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ImageStudioGuide } from './ImageStudioGuide';
import { useToast } from '../ui/Toast';
import { CropTab } from './CropTab';
import { CollageTab } from './CollageTab';
import { SliceTab } from './SliceTab';
import { ConvertTab } from './ConvertTab';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import type { ImageHandoff, ImageHandoffSource } from './types';

type StudioTab = 'crop' | 'collage' | 'slice' | 'convert';

const TABS: { id: StudioTab; label: readonly [string, string] }[] = [
  { id: 'crop', label: ['Crop', '裁剪'] },
  { id: 'collage', label: ['Collage', '拼图'] },
  { id: 'slice', label: ['Slice', '切图'] },
  { id: 'convert', label: ['Convert', '格式转换'] },
];

function resolveTab(value: string | null): StudioTab {
  if (value === 'crop' || value === 'collage' || value === 'slice' || value === 'convert') {
    return value;
  }
  return 'crop';
}

export function ImageStudio() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [handoff, setHandoff] = useState<ImageHandoff | null>(null);
  const handoffId = useRef(0);
  const active = resolveTab(searchParams.get('tab'));

  const switchTab = (tab: StudioTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const deliver = (files: File[], source: ImageHandoffSource) => {
    if (files.length === 0) return;
    handoffId.current += 1;
    setHandoff({ id: handoffId.current, files, source });
    switchTab('convert');
    toast.push(
      source === 'crop'
        ? t('Cropped image added to format conversion.', '裁剪结果已加入格式转换。')
        : source === 'collage'
          ? t('Collage added to format conversion.', '拼图已加入格式转换。')
          : t(
              `${files.length} slices added to format conversion.`,
              `${files.length} 张切图已加入格式转换。`,
            ),
      'success',
    );
  };

  return (
    <>
      <div
        role="tablist"
        aria-label={t('Image tools', '图片工具')}
        className="flex w-full gap-1 rounded-2xl border border-line bg-surface/70 p-1 sm:w-fit"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`image-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`image-panel-${tab.id}`}
            onClick={() => switchTab(tab.id)}
            className={cn(
              'h-9 flex-1 rounded-xl px-2.5 text-[12px] font-medium transition-colors duration-200 sm:flex-none sm:px-4',
              active === tab.id
                ? 'bg-ink text-paper'
                : 'text-muted hover:bg-sunken hover:text-ink',
            )}
          >
            {t(...tab.label)}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <div
          role="tabpanel"
          id="image-panel-crop"
          aria-labelledby="image-tab-crop"
          hidden={active !== 'crop'}
        >
          <CropTab active={active === 'crop'} onDeliver={(files) => deliver(files, 'crop')} />
        </div>
        <div
          role="tabpanel"
          id="image-panel-collage"
          aria-labelledby="image-tab-collage"
          hidden={active !== 'collage'}
        >
          <CollageTab
            active={active === 'collage'}
            onDeliver={(files) => deliver(files, 'collage')}
          />
        </div>
        <div
          role="tabpanel"
          id="image-panel-slice"
          aria-labelledby="image-tab-slice"
          hidden={active !== 'slice'}
        >
          <SliceTab active={active === 'slice'} onDeliver={(files) => deliver(files, 'slice')} />
        </div>
        <div
          role="tabpanel"
          id="image-panel-convert"
          aria-labelledby="image-tab-convert"
          hidden={active !== 'convert'}
        >
          <ConvertTab active={active === 'convert'} handoff={handoff} />
        </div>
      </div>

      <ImageStudioGuide tab={active} />
    </>
  );
}
