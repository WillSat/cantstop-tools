import { useCallback, useEffect, useRef } from 'react';
import { useImageCropper } from '../../hooks/useImageCropper';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { FILE_ACCEPT, sourceLabel } from '../../lib/formats';
import { t } from '../../lib/i18n';
import { FileDropzone } from '../common/FileDropzone';
import { ImageStage } from '../cropper/ImageStage';
import { CropSettingsPanel } from '../cropper/CropSettingsPanel';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { ImagePlusIcon, RotateCcwIcon, SpinnerIcon } from '../icons';

interface CropTabProps {
  active: boolean;
  onDeliver: (files: File[]) => void;
}

export function CropTab({ active, onDeliver }: CropTabProps) {
  const cropper = useImageCropper();
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!active || !cropper.source) return;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [active, cropper.source]);

  const handleFiles = useCallback(
    (files: File[]) => {
      if (cropper.isExporting) return;
      const file = files[0];
      if (file) void cropper.loadFile(file);
    },
    [cropper.isExporting, cropper.loadFile],
  );

  useWindowPaste(handleFiles, active);

  const handleExport = async () => {
    const file = await cropper.exportImage();
    if (file) onDeliver([file]);
  };

  const source = cropper.source;

  return (
    <div>
      {!source ? (
        <div>
          {cropper.isLoading ? (
            <div className="flex h-[380px] flex-col items-center justify-center gap-3 rounded-[26px] border border-line bg-surface/70 shadow-panel">
              <SpinnerIcon size={20} className="text-accent" />
              <p className="text-[12px] text-muted">{t('Reading image', '正在读取图片')}</p>
            </div>
          ) : (
            <FileDropzone
              onFiles={handleFiles}
              multiple={false}
              title={t('Drop an image here, or click to choose', '拖入图片，或点击选择')}
              draggingTitle={t('Drop to open the image', '松开以打开图片')}
              chooseLabel={t('Choose an image', '选择图片')}
            />
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px] lg:gap-6">
          <div className="min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p
                    className="truncate text-[12.5px] font-medium text-ink"
                    title={source.file.name}
                  >
                    {source.file.name}
                  </p>
                  <span className="shrink-0 rounded-full bg-sunken px-1.5 py-0.5 font-mono text-[9px] text-muted">
                    {sourceLabel(source.source)}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-faint">
                  {source.width} × {source.height}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <IconButton
                  label={t('Reset crop', '重置裁剪')}
                  onClick={
                    cropper.mode === 'calibration' ? cropper.resetCorners : cropper.resetCrop
                  }
                  disabled={cropper.isExporting || cropper.isLoading}
                >
                  <RotateCcwIcon size={15} />
                </IconButton>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ImagePlusIcon size={13} />}
                  onClick={() => replaceInputRef.current?.click()}
                  disabled={cropper.isExporting || cropper.isLoading}
                >
                  {t('Replace image', '更换图片')}
                </Button>
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept={FILE_ACCEPT}
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(event) => {
                    handleFiles(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
              </div>
            </div>

            <div className="relative p-3 sm:p-4">
              <ImageStage
                previewUrl={source.previewUrl}
                previewWidth={source.previewWidth}
                previewHeight={source.previewHeight}
                mode={cropper.mode}
                crop={cropper.crop}
                ratio={cropper.ratio}
                corners={cropper.corners}
                disabled={cropper.isExporting || cropper.isLoading}
                onCropChange={cropper.setCrop}
                onCornersChange={cropper.setCorners}
              />

              {cropper.isLoading ? (
                <div className="absolute inset-3 flex flex-col items-center justify-center gap-2 rounded-[20px] bg-surface/80 backdrop-blur-sm sm:inset-4">
                  <SpinnerIcon size={18} className="text-accent" />
                  <span className="text-[11px] text-muted">
                    {t('Reading image', '正在读取图片')}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <aside className="min-w-0 lg:sticky lg:top-24">
            <CropSettingsPanel
              mode={cropper.mode}
              preset={cropper.preset}
              customRatio={cropper.customRatio}
              pixelSize={cropper.pixelSize}
              outputSize={cropper.outputSize}
              previewUrl={source.previewUrl}
              corners={cropper.corners}
              quadValid={cropper.quadValid}
              isExporting={cropper.isExporting}
              exportStage={cropper.exportStage}
              onModeChange={cropper.setMode}
              onPresetChange={cropper.setRatioPreset}
              onCustomRatioChange={cropper.setCustomRatio}
              onPixelSizeChange={cropper.setPixelSize}
              onExport={() => void handleExport()}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
