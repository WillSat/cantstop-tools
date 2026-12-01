import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { getCropClient } from '../lib/crop/client';
import {
  clampCorner,
  cornersFromRect,
  cropPixelSize,
  defaultCrop,
  fitAspect,
  fitAspectMax,
  isConvexQuad,
  MAX_OUTPUT_SIDE,
  perspectiveOutputSize,
  quadArea,
  type CropMode,
  type CropRect,
  type CropStage,
  type Point,
} from '../lib/crop/geometry';
import { RATIO_PRESETS, type CropOutputFormat, type RatioPresetId } from '../lib/crop/presets';
import { detectSourceFormat, type SourceFormat } from '../lib/formats';
import { t } from '../lib/i18n';
import { baseName, formatBytes, triggerDownload } from '../lib/utils';

export interface CropSource {
  file: File;
  source: SourceFormat;
  width: number;
  height: number;
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
}

export interface PixelSize {
  width: number;
  height: number;
}

const PIXEL_MIN = 16;

function clampPixel(value: number): number {
  return Math.min(MAX_OUTPUT_SIDE, Math.max(PIXEL_MIN, Math.round(Number.isFinite(value) ? value : PIXEL_MIN)));
}

function defaultFormat(source: SourceFormat): CropOutputFormat {
  if (source === 'png') return 'png';
  if (source === 'webp') return 'webp';
  return 'jpg';
}

function defaultExportName(fileName: string, format: CropOutputFormat, calibration: boolean): string {
  const suffix = calibration ? 'corrected' : 'cropped';
  return `${baseName(fileName)}-${suffix}.${format}`;
}

export function useImageCropper() {
  const toast = useToast();
  const [source, setSource] = useState<CropSource | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setModeState] = useState<CropMode>('ratio');
  const [crop, setCrop] = useState<CropRect>(() => defaultCrop());
  const [preset, setPreset] = useState<RatioPresetId>('free');
  const [customRatio, setCustomRatioState] = useState<PixelSize>({ width: 4, height: 3 });
  const [pixelSize, setPixelSizeState] = useState<PixelSize>({ width: 1200, height: 800 });
  const [corners, setCorners] = useState<Point[]>(() => cornersFromRect(defaultCrop()));
  const [format, setFormat] = useState<CropOutputFormat>('jpg');
  const [quality, setQuality] = useState(92);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStage, setExportStage] = useState<CropStage | null>(null);

  const previewUrlRef = useRef<string | null>(null);
  const loadIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const ratio = useMemo<number | null>(() => {
    if (mode === 'ratio') {
      if (preset === 'custom') {
        return customRatio.width > 0 && customRatio.height > 0
          ? customRatio.width / customRatio.height
          : null;
      }
      return RATIO_PRESETS.find((item) => item.id === preset)?.ratio ?? null;
    }
    if (mode === 'pixel') {
      return pixelSize.width > 0 && pixelSize.height > 0
        ? pixelSize.width / pixelSize.height
        : null;
    }
    return null;
  }, [mode, preset, customRatio, pixelSize]);

  const quadValid = useMemo(() => isConvexQuad(corners) && quadArea(corners) > 0.005, [corners]);

  const outputSize = useMemo(() => {
    if (!source) return { width: 0, height: 0 };
    if (mode === 'pixel') {
      return { width: clampPixel(pixelSize.width), height: clampPixel(pixelSize.height) };
    }
    if (mode === 'calibration') {
      return perspectiveOutputSize(corners, source.width, source.height);
    }
    return cropPixelSize(crop, source.width, source.height);
  }, [source, mode, crop, corners, pixelSize]);

  const applyRatio = useCallback(
    (nextRatio: number | null, baseCrop: CropRect = crop) => {
      if (!source || !nextRatio) return;
      setCrop(fitAspectMax(baseCrop, nextRatio, source.width, source.height));
    },
    [source, crop],
  );

  const loadFile = useCallback(
    async (file: File) => {
      const detected = detectSourceFormat(file);
      if (detected === 'unknown' || file.size === 0) {
        toast.push(t('Unrecognized image format', '无法识别这张图片的格式'), 'error');
        return;
      }
      const loadId = loadIdRef.current + 1;
      loadIdRef.current = loadId;
      setIsLoading(true);
      try {
        const preview = await getCropClient().loadPreview(file);
        if (loadIdRef.current !== loadId) return;
        const url = URL.createObjectURL(preview.blob);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = url;
        const initial = defaultCrop();
        setSource({
          file,
          source: detected,
          width: preview.width,
          height: preview.height,
          previewUrl: url,
          previewWidth: preview.previewWidth,
          previewHeight: preview.previewHeight,
        });
        setModeState('ratio');
        setPreset('free');
        setCrop(initial);
        setCorners(cornersFromRect(initial));
        setPixelSizeState({
          width: clampPixel(initial.w * preview.width),
          height: clampPixel(initial.h * preview.height),
        });
        setFormat(defaultFormat(detected));
        setQuality(defaultFormat(detected) === 'png' ? 100 : 92);
      } catch (error) {
        toast.push(
          error instanceof Error ? error.message : t('Could not load this image', '图片读取失败'),
          'error',
        );
      } finally {
        if (loadIdRef.current === loadId) setIsLoading(false);
      }
    },
    [toast],
  );

  const setMode = useCallback(
    (next: CropMode) => {
      if (next === mode) return;
      if (next === 'calibration') {
        setCorners(cornersFromRect(crop));
      }
      if (next === 'pixel') {
        const nextSize = cropPixelSize(crop, source?.width ?? 1, source?.height ?? 1);
        setPixelSizeState({ width: clampPixel(nextSize.width), height: clampPixel(nextSize.height) });
        applyRatio(clampPixel(nextSize.width) / clampPixel(nextSize.height));
      }
      if (next === 'ratio') {
        const targetRatio =
          preset === 'custom'
            ? customRatio.width / customRatio.height
            : (RATIO_PRESETS.find((item) => item.id === preset)?.ratio ?? null);
        applyRatio(targetRatio);
      }
      setModeState(next);
    },
    [mode, crop, source, preset, customRatio, applyRatio],
  );

  const setRatioPreset = useCallback(
    (id: RatioPresetId) => {
      setPreset(id);
      if (id === 'custom') {
        applyRatio(customRatio.width / customRatio.height);
        return;
      }
      const next = RATIO_PRESETS.find((item) => item.id === id);
      applyRatio(next?.ratio ?? null);
    },
    [applyRatio, customRatio],
  );

  const setCustomRatio = useCallback(
    (width: number, height: number) => {
      const nextWidth = Math.max(1, Math.min(999, Math.round(width) || 1));
      const nextHeight = Math.max(1, Math.min(999, Math.round(height) || 1));
      setCustomRatioState({ width: nextWidth, height: nextHeight });
      setPreset('custom');
      applyRatio(nextWidth / nextHeight);
    },
    [applyRatio],
  );

  const setPixelSize = useCallback(
    (width: number, height: number) => {
      const nextWidth = clampPixel(width);
      const nextHeight = clampPixel(height);
      setPixelSizeState({ width: nextWidth, height: nextHeight });
      applyRatio(nextWidth / nextHeight);
    },
    [applyRatio],
  );

  const updateCorners = useCallback((next: Point[]) => {
    setCorners(next.map((corner) => clampCorner(corner)));
  }, []);

  const resetCrop = useCallback(() => {
    const initial = defaultCrop();
    setCrop(initial);
    setCorners(cornersFromRect(initial));
    if (mode === 'ratio' && ratio) {
      setCrop(fitAspect(initial, ratio, source?.width ?? 1, source?.height ?? 1));
    }
    if (mode === 'pixel') {
      const width = clampPixel(initial.w * (source?.width ?? 1));
      const height = clampPixel(initial.h * (source?.height ?? 1));
      setPixelSizeState({ width, height });
      setCrop(
        fitAspect(initial, width / height, source?.width ?? 1, source?.height ?? 1),
      );
    }
  }, [mode, ratio, source]);

  const resetCorners = useCallback(() => {
    setCorners(cornersFromRect(defaultCrop()));
  }, []);

  const exportImage = useCallback(async () => {
    if (!source || isExporting) return;
    if (mode === 'calibration' && !quadValid) {
      toast.push(
        t(
          'Adjust the four corners into a convex quadrilateral first',
          '请先调整四角，使其形成一个凸四边形',
        ),
        'error',
      );
      return;
    }
    const output = {
      width: Math.max(1, Math.round(outputSize.width)),
      height: Math.max(1, Math.round(outputSize.height)),
    };
    if (!output.width || !output.height) return;

    setIsExporting(true);
    setExportStage(null);
    try {
      const result = await getCropClient().export(
        {
          file: source.file,
          format,
          quality: format === 'png' ? 100 : quality,
          output,
          ...(mode === 'calibration'
            ? { quad: corners }
            : {
                crop: {
                  x: crop.x * source.width,
                  y: crop.y * source.height,
                  width: crop.w * source.width,
                  height: crop.h * source.height,
                },
              }),
        },
        (stage) => setExportStage(stage),
      );
      triggerDownload(
        result.blob,
        defaultExportName(source.file.name, format, mode === 'calibration'),
      );
      toast.push(
        t(
          `Exported ${result.width} × ${result.height} · ${formatBytes(result.blob.size)}`,
          `已导出 ${result.width} × ${result.height} · ${formatBytes(result.blob.size)}`,
        ),
        'success',
      );
    } catch (error) {
      toast.push(
        error instanceof Error ? error.message : t('Export failed. Please try again.', '导出失败，请重试'),
        'error',
      );
    } finally {
      setIsExporting(false);
      setExportStage(null);
    }
  }, [source, isExporting, mode, quadValid, outputSize, format, quality, corners, crop, toast]);

  return {
    source,
    isLoading,
    mode,
    crop,
    preset,
    customRatio,
    pixelSize,
    corners,
    ratio,
    quadValid,
    outputSize,
    format,
    quality,
    isExporting,
    exportStage,
    setMode,
    setRatioPreset,
    setCustomRatio,
    setPixelSize,
    setCrop,
    setCorners: updateCorners,
    resetCrop,
    resetCorners,
    setFormat,
    setQuality,
    loadFile,
    exportImage,
  };
}
