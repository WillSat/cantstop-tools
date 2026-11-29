import { useCallback, useEffect, useRef } from 'react';
import { useImageCropper } from '../hooks/useImageCropper';
import { usePageMeta, useWindowPaste } from '../hooks/useSiteMeta';
import { FILE_ACCEPT, SOURCE_LABEL } from '../lib/formats';
import { CROP_FORMATS, CROP_STAGE_LABEL } from '../lib/crop/presets';
import { FileDropzone } from '../components/common/FileDropzone';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ImageStage } from '../components/cropper/ImageStage';
import { CropSettingsPanel } from '../components/cropper/CropSettingsPanel';
import { MobileCropBar } from '../components/cropper/MobileCropBar';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { ImagePlusIcon, RotateCcwIcon, SpinnerIcon } from '../components/icons';

export function ImageCropperPage() {
  const cropper = useImageCropper();
  const replaceInputRef = useRef<HTMLInputElement>(null);

  usePageMeta(
    '图片裁剪 · Cantstop Tools',
    '在浏览器里按固定比例、自定义比例或像素裁剪图片，也可以拖动四角做透视校正。所有处理都在本地完成。',
  );

  useEffect(() => {
    if (!cropper.source) return;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [cropper.source]);

  const handleFiles = useCallback(
    (files: File[]) => {
      if (cropper.isExporting) return;
      const file = files[0];
      if (file) void cropper.loadFile(file);
    },
    [cropper.isExporting, cropper.loadFile],
  );

  useWindowPaste(handleFiles);

  const source = cropper.source;
  const canExport =
    Boolean(source) &&
    !cropper.isExporting &&
    cropper.outputSize.width > 0 &&
    cropper.outputSize.height > 0 &&
    (cropper.mode !== 'calibration' || cropper.quadValid);
  const formatLabel = CROP_FORMATS.find((item) => item.id === cropper.format)?.label ?? 'JPG';
  const stageLabel = cropper.exportStage ? CROP_STAGE_LABEL[cropper.exportStage] : null;

  return (
    <div className="container-page pb-32 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title="图片裁剪" />

      {!source ? (
        <div className="mt-8">
          {cropper.isLoading ? (
            <div className="flex h-[380px] flex-col items-center justify-center gap-3 rounded-[26px] border border-line bg-surface/70 shadow-panel">
              <SpinnerIcon size={20} className="text-accent" />
              <p className="text-[12px] text-muted">正在读取图片</p>
            </div>
          ) : (
            <FileDropzone onFiles={handleFiles} multiple={false} />
          )}
        </div>
      ) : (
        <>
          <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px] lg:gap-6">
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
                      {SOURCE_LABEL[source.source]}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] tabular-nums text-faint">
                    {source.width} × {source.height}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <IconButton
                    label="重置裁剪"
                    onClick={cropper.mode === 'calibration' ? cropper.resetCorners : cropper.resetCrop}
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
                    更换图片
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
                    <span className="text-[11px] text-muted">正在读取图片</span>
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
                format={cropper.format}
                quality={cropper.quality}
                isExporting={cropper.isExporting}
                exportStage={cropper.exportStage}
                onModeChange={cropper.setMode}
                onPresetChange={cropper.setRatioPreset}
                onCustomRatioChange={cropper.setCustomRatio}
                onPixelSizeChange={cropper.setPixelSize}
                onFormatChange={cropper.setFormat}
                onQualityChange={cropper.setQuality}
                onExport={() => void cropper.exportImage()}
              />
            </aside>
          </div>

          <MobileCropBar
            formatLabel={formatLabel}
            outputWidth={cropper.outputSize.width}
            outputHeight={cropper.outputSize.height}
            isExporting={cropper.isExporting}
            stageLabel={stageLabel}
            disabled={!canExport}
            onExport={() => void cropper.exportImage()}
          />
        </>
      )}
    </div>
  );
}
