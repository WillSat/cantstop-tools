import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { SpectrogramEngine, type SpectrogramStatus } from '../lib/audio/SpectrogramEngine';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type SpectrogramSettings,
} from '../lib/audio/spectrum';

const INITIAL_STATUS: SpectrogramStatus = {
  source: 'idle',
  recording: false,
  recordingSeconds: 0,
  playing: false,
  fileName: null,
  currentTime: 0,
  duration: 0,
  recordingUrl: null,
  recordingMime: null,
  sampleRate: 0,
};

export function useSpectrogram() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SpectrogramEngine | null>(null);
  const toast = useToast();
  const [settings, setSettings] = useState<SpectrogramSettings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<SpectrogramStatus>(INITIAL_STATUS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    engineRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (status.sampleRate <= 0) return;
    const maxFreq = Math.floor(status.sampleRate / 2);
    setSettings((previous) =>
      previous.freqMax > maxFreq
        ? normalizeSettings({ ...previous, freqMax: maxFreq })
        : previous,
    );
  }, [status.sampleRate]);

  const run = useCallback(
    async (action: () => Promise<unknown> | unknown) => {
      setError(null);
      try {
        await action();
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : '操作失败，请重试。';
        setError(message);
        toast.push(message, 'error');
      }
    },
    [toast],
  );

  const toggleMic = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void run(() => engine.toggleMic());
  }, [run]);

  const toggleRecording = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void run(() => engine.toggleRecording());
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
      const message = caught instanceof Error ? caught.message : '无法保存截图。';
      setError(message);
      toast.push(message, 'error');
      return null;
    }
  }, [toast]);

  const updateSettings = useCallback((patch: Partial<SpectrogramSettings>) => {
    setSettings((previous) => {
      const next = { ...previous, ...patch };
      const maxFreq = status.sampleRate ? Math.floor(status.sampleRate / 2) : 24000;
      if (next.freqMax > maxFreq) next.freqMax = maxFreq;
      return normalizeSettings(next);
    });
  }, [status.sampleRate]);

  const toggleSettings = useCallback(() => {
    setSettingsOpen((open) => !open);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    canvasRef,
    status,
    settings,
    settingsOpen,
    error,
    maxFrequency: status.sampleRate ? Math.floor(status.sampleRate / 2) : 24000,
    toggleMic,
    toggleRecording,
    importFile,
    togglePlayback,
    seekTo,
    resetMaxHold,
    captureScreenshot,
    updateSettings,
    toggleSettings,
    clearError,
  };
}
