import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { SpectrogramEngine, type SpectrogramStatus } from '../lib/audio/SpectrogramEngine';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type SpectrogramSettings,
} from '../lib/audio/spectrum';
import { useLanguage } from '../i18n/I18nProvider';
import { t } from '../lib/i18n';

const INITIAL_STATUS: SpectrogramStatus = {
  peak: null,
  source: 'idle',
  playing: false,
  fileName: null,
  currentTime: 0,
  duration: 0,
  sampleRate: 0,
};

export function useSpectrogram() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SpectrogramEngine | null>(null);
  const toast = useToast();
  const { language } = useLanguage();
  const [settings, setSettings] = useState<SpectrogramSettings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<SpectrogramStatus>(INITIAL_STATUS);
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const [settingsOpen, setSettingsOpen] = useState(wide);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const change = () => {
      setWide(media.matches);
      setSettingsOpen(media.matches);
    };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new SpectrogramEngine(canvasRef.current, settings, setStatus);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // The engine is created once; settings are synced by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The empty-state copy is drawn directly onto the canvas, so repaint it when
  // the language changes.
  useEffect(() => {
    engineRef.current?.redraw();
  }, [language]);

  useEffect(() => {
    engineRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (status.sampleRate <= 0) return;
    const maxFreq = Math.floor(status.sampleRate / 2);
    setSettings((previous) =>
      previous.freqMax > maxFreq ? normalizeSettings(previous, maxFreq) : previous,
    );
  }, [status.sampleRate]);

  const run = useCallback(
    async (action: () => Promise<unknown> | unknown) => {
      if (pending.current) return;
      pending.current = true;
      setBusy(true);
      setError(null);
      try {
        await action();
      } catch (caught) {
        const message =
          caught instanceof Error
            ? caught.message
            : t('Something went wrong. Please try again.', '操作失败，请重试。');
        setError(message);
        toast.push(message, 'error');
      } finally {
        pending.current = false;
        setBusy(false);
      }
    },
    [toast],
  );

  const toggleMic = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void run(() => engine.toggleMic());
  }, [run]);

  const importFile = useCallback(
    (file: File) => {
      const engine = engineRef.current;
      if (!engine) return;
      void run(() => engine.importFile(file));
    },
    [run],
  );

  const togglePlayback = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void run(() => engine.togglePlayback());
  }, [run]);

  const seekTo = useCallback((ratio: number) => {
    engineRef.current?.seekTo(ratio);
  }, []);

  const resetMaxHold = useCallback(() => {
    engineRef.current?.resetMaxHold();
  }, []);

  const captureScreenshot = useCallback(async (): Promise<Blob | null> => {
    const engine = engineRef.current;
    if (!engine) return null;
    try {
      return await engine.captureScreenshot();
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : t('Could not save the screenshot.', '无法保存截图。');
      setError(message);
      toast.push(message, 'error');
      return null;
    }
  }, [toast]);

  const updateSettings = useCallback(
    (patch: Partial<SpectrogramSettings>) => {
      setSettings((previous) => {
        const next = { ...previous, ...patch };
        const maxFreq = status.sampleRate ? Math.floor(status.sampleRate / 2) : 24000;
        return normalizeSettings(next, maxFreq);
      });
    },
    [status.sampleRate],
  );

  const toggleSettings = useCallback(() => {
    setSettingsOpen((open) => !open);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    canvasRef,
    status,
    settings,
    wide,
    busy,
    settingsOpen,
    error,
    maxFrequency: status.sampleRate ? Math.min(24000, Math.floor(status.sampleRate / 2)) : 24000,
    toggleMic,
    importFile,
    togglePlayback,
    seekTo,
    resetMaxHold,
    captureScreenshot,
    updateSettings,
    toggleSettings,
    clearSource: () => engineRef.current?.clearSource(),
    clearError,
  };
}
