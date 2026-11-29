import {
  COLORMAP,
  buildLogBins,
  dbTicks,
  dbToColorIndex,
  detectPeaks,
  axisFrequencyLabel,
  formatPeakHz,
  frequencyToX,
  normalizeSettings,
  sampleSpectrum,
  timeStepForWindow,
  visibleFrequencyTicks,
  type SpectrogramSettings,
} from './spectrum';

export type AudioSourceKind = 'idle' | 'mic' | 'file';

export interface SpectrogramStatus {
  source: AudioSourceKind;
  recording: boolean;
  recordingSeconds: number;
  playing: boolean;
  fileName: string | null;
  currentTime: number;
  duration: number;
  recordingUrl: string | null;
  recordingMime: string | null;
  sampleRate: number;
}

type StatusListener = (status: SpectrogramStatus) => void;
type Rect = { x: number; y: number; w: number; h: number };

const FRAME_MS = 1000 / 30;
const ROWS_PER_SECOND = 15;
const DPR_MAX = 2;
const MONO = '"JetBrains Mono Variable", ui-monospace, Menlo, monospace';
const INACTIVE_DB = Number.NEGATIVE_INFINITY;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function recorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? null;
}

export class SpectrogramEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private settings: SpectrogramSettings;
  private onStatus: StatusListener;
  private resizeObserver: ResizeObserver;

  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private recorder: MediaRecorder | null = null;
  private recordingChunks: Blob[] = [];
  private recordingStartedAt = 0;
  private recordingUrl: string | null = null;
  private recordingMimeType: string | null = null;

  private audioEl: HTMLAudioElement;
  private fileSource: MediaElementAudioSourceNode | null = null;
  private fileObjectUrl: string | null = null;

  private source: AudioSourceKind = 'idle';
  private playing = false;
  private recording = false;
  private disposed = false;

  private rafId: number | null = null;
  private loopRunning = false;
  private lastFrameAt = 0;
  private rowAccumulator = 0;
  private lastStatusAt = 0;

  private data = new Float32Array(0);
  private maxHold: Float32Array | null = null;
  private hasData = false;
  private sampleRate = 48000;

  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private plotX = 0;
  private plotW = 0;
  private spectrumTop = 0;
  private spectrumH = 0;
  private spectroTop = 0;
  private spectroH = 0;

  private specBins: Float32Array<ArrayBufferLike> = new Float32Array(0);
  private historyBins: Float32Array<ArrayBufferLike> = new Float32Array(0);
  private history: HTMLCanvasElement | null = null;
  private historyCtx: CanvasRenderingContext2D | null = null;
  private historyRows = 0;
  private historyFilled = 0;
  private rowImage: ImageData | null = null;

  private status: SpectrogramStatus = {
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

  constructor(
    canvas: HTMLCanvasElement,
    settings: SpectrogramSettings,
    onStatus: StatusListener,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器不支持 Canvas 2D。');
    this.canvas = canvas;
    this.ctx = context;
    this.settings = normalizeSettings(settings);
    this.onStatus = onStatus;

    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.style.display = 'none';
    this.audioEl.addEventListener('ended', this.handleEnded);
    document.body.appendChild(this.audioEl);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.draw();
  }

  setSettings(input: SpectrogramSettings): void {
    const previous = this.settings;
    const next = normalizeSettings(input);
    this.settings = next;

    if (this.analyser) {
      if (previous.fftSize !== next.fftSize) {
        this.analyser.fftSize = next.fftSize;
        this.data = new Float32Array(this.analyser.frequencyBinCount);
        this.maxHold = null;
      }
      this.analyser.smoothingTimeConstant = next.smoothing;
      this.analyser.minDecibels = next.dbMin;
      this.analyser.maxDecibels = next.dbMax;
    }

    const rebuildHistory =
      previous.fftSize !== next.fftSize ||
      previous.freqMin !== next.freqMin ||
      previous.freqMax !== next.freqMax ||
      previous.historySeconds !== next.historySeconds ||
      previous.dbMin !== next.dbMin ||
      previous.dbMax !== next.dbMax;

    if (rebuildHistory) {
      this.history = null;
      this.historyCtx = null;
      this.historyRows = 0;
      this.historyFilled = 0;
      this.rowImage = null;
      this.maxHold = null;
      this.buildBins();
      this.ensureHistory();
    }

    if (previous.maxHold !== next.maxHold) this.maxHold = null;
    this.draw();
  }

  resetMaxHold(): void {
    if (this.maxHold) this.maxHold.fill(INACTIVE_DB);
    this.draw();
  }

  async toggleMic(): Promise<void> {
    if (this.micStream) {
      this.stopMic();
      return;
    }
    await this.startMic();
  }

  async startMic(): Promise<void> {
    if (this.disposed) return;
    await this.ensureAudioContext();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风输入。');
    }
    if (this.micStream) return;

    this.pauseFile();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (this.disposed) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    this.micStream = stream;
    this.micSource = this.audioContext!.createMediaStreamSource(stream);
    this.micSource.connect(this.analyser!);
    this.masterGain!.gain.value = 0;

    this.source = 'mic';
    this.playing = false;
    this.resetAnalysis();
    this.emit({
      source: 'mic',
      playing: false,
      fileName: null,
      currentTime: 0,
      duration: 0,
    });
    this.startLoop();
  }

  stopMic(): void {
    if (this.recording) this.stopRecording();
    this.micSource?.disconnect();
    this.micSource = null;
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;
    this.source = 'idle';
    this.playing = false;
    this.stopLoop();
    this.emit({
      source: 'idle',
      recording: false,
      playing: false,
      fileName: null,
      currentTime: 0,
      duration: 0,
    });
    this.draw();
  }

  async toggleRecording(): Promise<void> {
    if (this.recording) {
      this.stopRecording();
      return;
    }
    await this.startRecording();
  }

  async startRecording(): Promise<void> {
    if (this.disposed) return;
    if (!this.micStream) await this.startMic();
    if (!this.micStream) return;
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('当前浏览器不支持录音。');
    }

    const mimeType = recorderMime();
    if (this.recordingUrl) URL.revokeObjectURL(this.recordingUrl);
    this.recordingUrl = null;
    this.recordingMimeType = null;
    this.recordingChunks = [];

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(this.micStream, { mimeType })
        : new MediaRecorder(this.micStream);
    } catch {
      throw new Error('无法开始录音，请检查麦克风权限。');
    }

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) this.recordingChunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      if (this.disposed) return;
      const type = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(this.recordingChunks, { type });
      this.recordingChunks = [];
      this.recording = false;
      this.recordingMimeType = type;
      if (this.recordingUrl) URL.revokeObjectURL(this.recordingUrl);
      this.recordingUrl = URL.createObjectURL(blob);
      this.emit({
        recording: false,
        recordingSeconds: (performance.now() - this.recordingStartedAt) / 1000,
        recordingUrl: this.recordingUrl,
        recordingMime: this.recordingMimeType,
      });
      this.draw();
    });

    this.recorder = recorder;
    this.recordingStartedAt = performance.now();
    this.recording = true;
    this.emit({ recording: true, recordingSeconds: 0 });
    recorder.start(250);
  }

  stopRecording(): void {
    if (!this.recorder || this.recorder.state === 'inactive') {
      this.recording = false;
      this.emit({ recording: false });
      return;
    }
    this.recording = false;
    this.emit({
      recording: false,
      recordingSeconds: (performance.now() - this.recordingStartedAt) / 1000,
    });
    this.recorder.stop();
  }

  async importFile(file: File): Promise<void> {
    if (this.disposed) return;
    await this.ensureAudioContext();
    if (this.micStream) this.stopMic();
    this.pauseFile();

    if (this.fileObjectUrl) URL.revokeObjectURL(this.fileObjectUrl);
    this.fileObjectUrl = URL.createObjectURL(file);
    this.audioEl.src = this.fileObjectUrl;
    this.audioEl.load();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let timer = 0;
      const cleanup = () => {
        settled = true;
        window.clearTimeout(timer);
        this.audioEl.removeEventListener('loadedmetadata', onReady);
        this.audioEl.removeEventListener('error', onError);
      };
      const onReady = () => {
        if (settled) return;
        cleanup();
        resolve();
      };
      const onError = () => {
        if (settled) return;
        cleanup();
        reject(new Error('无法读取这个音频文件。'));
      };
      this.audioEl.addEventListener('loadedmetadata', onReady, { once: true });
      this.audioEl.addEventListener('error', onError, { once: true });
      timer = window.setTimeout(() => {
        if (settled) return;
        if (this.audioEl.readyState >= 1) onReady();
        else onError();
      }, 5000);
    });

    if (!this.fileSource) {
      this.fileSource = this.audioContext!.createMediaElementSource(this.audioEl);
      this.fileSource.connect(this.analyser!);
    } else {
      this.fileSource.disconnect();
      this.fileSource.connect(this.analyser!);
    }
    this.masterGain!.gain.value = 1;

    this.source = 'file';
    this.playing = false;
    this.resetAnalysis();
    this.emit({
      source: 'file',
      playing: false,
      fileName: file.name,
      currentTime: 0,
      duration: this.audioEl.duration || 0,
    });

    try {
      await this.audioEl.play();
      if (this.disposed) return;
      this.playing = true;
      this.emit({ playing: true });
      this.audioEl.currentTime = 0;
      this.startLoop();
    } catch {
      this.playing = false;
      this.emit({ playing: false });
      this.draw();
    }
  }

  async togglePlayback(): Promise<void> {
    if (this.source !== 'file') return;
    if (this.playing) {
      this.pauseFile();
      return;
    }
    if (this.audioEl.ended || this.audioEl.currentTime >= (this.audioEl.duration || 0)) {
      this.audioEl.currentTime = 0;
    }
    await this.ensureAudioContext();
    try {
      await this.audioEl.play();
      this.playing = true;
      this.emit({ playing: true });
      this.startLoop();
    } catch {
      this.playing = false;
      this.emit({ playing: false });
      throw new Error('无法播放这个音频文件。');
    }
  }

  seekTo(ratio: number): void {
    if (this.source !== 'file' || !Number.isFinite(this.audioEl.duration)) return;
    const time = clamp(ratio, 0, 1) * this.audioEl.duration;
    this.audioEl.currentTime = time;
    this.emit({
      currentTime: time,
      duration: this.audioEl.duration,
    });
    if (!this.playing) this.draw();
  }

  async captureScreenshot(): Promise<Blob | null> {
    this.draw();
    return new Promise((resolve) => {
      this.canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.audioEl.pause();
    this.audioEl.removeEventListener('ended', this.handleEnded);
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micSource?.disconnect();
    this.fileSource?.disconnect();
    this.analyser?.disconnect();
    this.masterGain?.disconnect();
    this.audioEl.remove();
    if (this.fileObjectUrl) URL.revokeObjectURL(this.fileObjectUrl);
    if (this.recordingUrl) URL.revokeObjectURL(this.recordingUrl);
    this.audioContext?.close().catch(() => {});
  }

  private emit(partial: Partial<SpectrogramStatus>): void {
    if (this.disposed) return;
    this.status = { ...this.status, ...partial };
    this.onStatus(this.status);
  }

  private async ensureAudioContext(): Promise<void> {
    if (!this.audioContext) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('当前浏览器不支持 Web Audio。');
      this.audioContext = new Ctor();
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = this.settings.fftSize;
      analyser.smoothingTimeConstant = this.settings.smoothing;
      analyser.minDecibels = this.settings.dbMin;
      analyser.maxDecibels = this.settings.dbMax;
      const gain = this.audioContext.createGain();
      gain.gain.value = 1;
      analyser.connect(gain);
      gain.connect(this.audioContext.destination);
      this.analyser = analyser;
      this.masterGain = gain;
      this.data = new Float32Array(analyser.frequencyBinCount);
      this.sampleRate = this.audioContext.sampleRate;
      this.emit({ sampleRate: this.sampleRate });
      this.buildBins();
      this.ensureHistory();
    }
    if (this.audioContext.state === 'suspended') await this.audioContext.resume();
  }

  private pauseFile(): void {
    if (!this.audioEl.paused) this.audioEl.pause();
    this.playing = false;
    if (this.source === 'file') {
      this.stopLoop();
      this.emit({ playing: false, currentTime: this.audioEl.currentTime || 0 });
      this.draw();
    }
  }

  private handleEnded = (): void => {
    this.playing = false;
    this.stopLoop();
    this.emit({ playing: false, currentTime: this.audioEl.duration || 0 });
    this.draw();
  };

  private resetAnalysis(): void {
    this.clearHistory();
    this.maxHold = null;
    this.data.fill(INACTIVE_DB);
    this.hasData = false;
  }

  private clearHistory(): void {
    this.historyFilled = 0;
    if (this.historyCtx && this.history) {
      this.historyCtx.clearRect(0, 0, this.history.width, this.history.height);
    }
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    if (width === this.cssW && height === this.cssH && dpr === this.dpr) return;

    this.cssW = width;
    this.cssH = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const left = width < 460 ? 40 : 52;
    const right = width < 460 ? 10 : 16;
    const top = 16;
    const bottom = 30;
    const gap = 20;
    const usable = Math.max(80, height - top - bottom - gap);
    const spectrumH = Math.round(usable * 0.44);
    this.plotX = left;
    this.plotW = Math.max(40, width - left - right);
    this.spectrumTop = top;
    this.spectrumH = spectrumH;
    this.spectroTop = top + spectrumH + gap;
    this.spectroH = Math.max(40, usable - spectrumH);

    this.history = null;
    this.historyCtx = null;
    this.historyRows = 0;
    this.historyFilled = 0;
    this.rowImage = null;
    this.buildBins();
    this.ensureHistory();
    this.draw();
  }

  private buildBins(): void {
    const maxFreq = Math.min(this.settings.freqMax, this.sampleRate / 2);
    this.specBins = buildLogBins(
      this.plotW,
      this.sampleRate,
      this.settings.fftSize,
      this.settings.freqMin,
      maxFreq,
    );
    if (this.history) {
      this.historyBins = buildLogBins(
        this.history.width,
        this.sampleRate,
        this.settings.fftSize,
        this.settings.freqMin,
        maxFreq,
      );
    }
  }

  private ensureHistory(): void {
    if (this.plotW <= 0) return;
    const width = Math.max(1, Math.round(this.plotW * this.dpr));
    const rows = Math.max(1, Math.round(this.settings.historySeconds * ROWS_PER_SECOND));
    if (this.history && this.history.width === width && this.history.height === rows) {
      return;
    }
    this.history = document.createElement('canvas');
    this.history.width = width;
    this.history.height = rows;
    this.historyCtx = this.history.getContext('2d');
    if (!this.historyCtx) return;
    this.historyRows = rows;
    this.historyFilled = 0;
    this.rowImage = this.historyCtx.createImageData(width, 1);
    this.historyBins = buildLogBins(
      width,
      this.sampleRate,
      this.settings.fftSize,
      this.settings.freqMin,
      Math.min(this.settings.freqMax, this.sampleRate / 2),
    );
  }

  private pushHistoryRow(): void {
    if (!this.history || !this.historyCtx || !this.rowImage) return;
    const width = this.history.width;
    if (this.historyFilled > 0 && this.historyRows > 1) {
      this.historyCtx.drawImage(
        this.history,
        0,
        0,
        width,
        this.historyRows - 1,
        0,
        1,
        width,
        this.historyRows - 1,
      );
    }

    const pixels = this.rowImage.data;
    for (let x = 0; x < width; x += 1) {
      const db = sampleSpectrum(this.data, this.historyBins, x);
      const index = dbToColorIndex(db, this.settings.dbMin, this.settings.dbMax);
      const offset = x * 4;
      pixels[offset] = COLORMAP[index];
      pixels[offset + 1] = COLORMAP[index + 1];
      pixels[offset + 2] = COLORMAP[index + 2];
      pixels[offset + 3] = 255;
    }
    this.historyCtx.putImageData(this.rowImage, 0, 0);
    this.historyFilled = Math.min(this.historyRows, this.historyFilled + 1);
  }

  private startLoop(): void {
    if (this.loopRunning || this.disposed) return;
    this.loopRunning = true;
    this.lastFrameAt = performance.now();
    this.rowAccumulator = 0;
    this.lastStatusAt = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  private stopLoop(): void {
    this.loopRunning = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  private loop = (now: number): void => {
    if (!this.loopRunning || this.disposed) {
      this.rafId = null;
      return;
    }
    const elapsed = Math.min(250, now - this.lastFrameAt);
    if (elapsed >= FRAME_MS) {
      this.lastFrameAt = now;
      if (this.analyser && this.data.length > 0) {
        this.analyser.getFloatFrequencyData(this.data);
        this.hasData = true;
        if (this.settings.maxHold) {
          if (!this.maxHold || this.maxHold.length !== this.data.length) {
            this.maxHold = new Float32Array(this.data.length).fill(INACTIVE_DB);
          }
          for (let i = 0; i < this.data.length; i += 1) {
            if (this.data[i] > this.maxHold[i]) this.maxHold[i] = this.data[i];
          }
        }
        this.rowAccumulator += elapsed;
        let rows = 0;
        while (this.rowAccumulator >= 1000 / ROWS_PER_SECOND && rows < 3) {
          this.pushHistoryRow();
          this.rowAccumulator -= 1000 / ROWS_PER_SECOND;
          rows += 1;
        }
        this.draw();
      }

      if (now - this.lastStatusAt > 250) {
        this.lastStatusAt = now;
        this.emitProgress(now);
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private emitProgress(now: number): void {
    const partial: Partial<SpectrogramStatus> = {};
    if (this.recording) {
      partial.recordingSeconds = (now - this.recordingStartedAt) / 1000;
    }
    if (this.source === 'file') {
      partial.currentTime = this.audioEl.currentTime || 0;
      partial.duration = this.audioEl.duration || 0;
    }
    if (Object.keys(partial).length > 0) this.emit(partial);
  }

  private dbY(db: number): number {
    const value = clamp(db, this.settings.dbMin, this.settings.dbMax);
    const fraction = (this.settings.dbMax - value) / (this.settings.dbMax - this.settings.dbMin);
    return this.spectrumTop + fraction * this.spectrumH;
  }

  private effectiveMaxFreq(): number {
    return Math.min(this.settings.freqMax, this.sampleRate / 2);
  }

  private draw(): void {
    if (!this.ctx || this.cssW <= 0 || this.cssH <= 0) return;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    ctx.fillStyle = '#08090b';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(this.plotX, this.spectrumTop, this.plotW, this.spectrumH);
    ctx.fillStyle = '#06070a';
    ctx.fillRect(this.plotX, this.spectroTop, this.plotW, this.spectroH);

    this.drawHistory(ctx);
    this.drawFrequencyGrid(ctx);
    this.drawDbGrid(ctx);
    this.drawTimeGrid(ctx);
    this.drawSpectrum(ctx);
    this.drawPeaks(ctx);
    this.drawLabels(ctx);

    if (!this.hasData) this.drawEmptyState(ctx);
  }

  private drawHistory(ctx: CanvasRenderingContext2D): void {
    if (!this.history || this.historyFilled <= 0) return;
    const sourceHeight = Math.min(this.historyFilled, this.historyRows);
    const destinationHeight = (sourceHeight / this.historyRows) * this.spectroH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.plotX, this.spectroTop, this.plotW, this.spectroH);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(
      this.history,
      0,
      0,
      this.history.width,
      sourceHeight,
      this.plotX,
      this.spectroTop,
      this.plotW,
      destinationHeight,
    );
    ctx.restore();
  }

  private drawFrequencyGrid(ctx: CanvasRenderingContext2D): void {
    const min = this.settings.freqMin;
    const max = this.effectiveMaxFreq();
    const ticks = visibleFrequencyTicks(min, max);
    for (const tick of ticks) {
      const x = this.plotX + frequencyToX(tick, min, max, this.plotW);
      const major = tick === 10 || tick === 100 || tick === 1000 || tick === 10000;
      ctx.strokeStyle = major ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, this.spectrumTop);
      ctx.lineTo(x, this.spectrumTop + this.spectrumH);
      ctx.moveTo(x, this.spectroTop);
      ctx.lineTo(x, this.spectroTop + this.spectroH);
      ctx.stroke();
    }
  }

  private drawDbGrid(ctx: CanvasRenderingContext2D): void {
    const ticks = dbTicks(this.settings.dbMin, this.settings.dbMax);
    ctx.font = `9px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const db of ticks) {
      const y = this.dbY(db);
      ctx.strokeStyle = 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(this.plotX, y);
      ctx.lineTo(this.plotX + this.plotW, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(String(db), this.plotX - 8, y);
    }
  }

  private drawTimeGrid(ctx: CanvasRenderingContext2D): void {
    const step = timeStepForWindow(this.settings.historySeconds);
    ctx.font = `9px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= this.settings.historySeconds; t += step) {
      const ratio = t / this.settings.historySeconds;
      const y = this.spectroTop + ratio * this.spectroH;
      if (t > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.055)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.plotX, y);
        ctx.lineTo(this.plotX + this.plotW, y);
        ctx.stroke();
      }
      const labelY = clamp(y, this.spectroTop + 6, this.spectroTop + this.spectroH - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillText(t === 0 ? '0s' : `-${t}s`, this.plotX - 8, labelY);
    }
  }

  private drawSpectrum(ctx: CanvasRenderingContext2D): void {
    const drawLine = (values: Float32Array | null, color: string, width: number) => {
      if (!values || values.length === 0) return;
      ctx.beginPath();
      let started = false;
      for (let x = 0; x < this.specBins.length; x += 1) {
        const db = sampleSpectrum(values, this.specBins, x);
        if (!Number.isFinite(db)) {
          started = false;
          continue;
        }
        const px = this.plotX + x;
        const py = this.dbY(db);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    if (this.settings.maxHold) drawLine(this.maxHold, 'rgba(186,62,73,0.9)', 1.1);
    drawLine(this.data, '#ffd166', 1.6);
  }

  private drawPeaks(ctx: CanvasRenderingContext2D): void {
    if (!this.hasData || !this.data.length) return;
    const peaks = detectPeaks(
      this.data,
      this.sampleRate,
      this.settings.fftSize,
      this.settings.freqMin,
      this.effectiveMaxFreq(),
      this.settings.peakCount,
      this.settings.dbMin + 12,
    );
    if (peaks.length === 0) return;

    ctx.font = `10px ${MONO}`;
    const labels: Rect[] = [];
    const placed: Array<{ x: number; y: number; text: string; rect: Rect }> = [];

    for (const peak of peaks) {
      const x = this.plotX + frequencyToX(peak.frequency, this.settings.freqMin, this.effectiveMaxFreq(), this.plotW);
      const y = this.dbY(peak.db);
      const text = formatPeakHz(peak.frequency);
      const width = Math.min(this.plotW - 8, ctx.measureText(text).width + 12);
      const height = 18;
      const candidates: Rect[] = [
        { x: x - width / 2, y: y - 34, w: width, h: height },
        { x: x + 9, y: y - 34, w: width, h: height },
        { x: x - width - 9, y: y - 34, w: width, h: height },
        { x: x - width / 2, y: y - 52, w: width, h: height },
        { x: x + 9, y: y - 52, w: width, h: height },
        { x: x - width - 9, y: y - 52, w: width, h: height },
        { x: x + 11, y: y - height / 2, w: width, h: height },
        { x: x - width - 11, y: y - height / 2, w: width, h: height },
        { x: x - width / 2, y: y + 10, w: width, h: height },
        { x: x + 9, y: y + 10, w: width, h: height },
        { x: x - width - 9, y: y + 10, w: width, h: height },
        { x: x - width / 2, y: y + 28, w: width, h: height },
      ];
      let chosen: Rect | null = null;
      let fallback: { rect: Rect; overlap: number } | null = null;
      for (const candidate of candidates) {
        const rect = {
          x: clamp(candidate.x, this.plotX + 3, this.plotX + this.plotW - candidate.w - 3),
          y: clamp(candidate.y, this.spectrumTop + 3, this.spectrumTop + this.spectrumH - candidate.h - 3),
          w: candidate.w,
          h: candidate.h,
        };
        let overlapArea = 0;
        for (const other of labels) {
          const xOverlap = Math.max(
            0,
            Math.min(rect.x + rect.w, other.x + other.w) - Math.max(rect.x, other.x),
          );
          const yOverlap = Math.max(
            0,
            Math.min(rect.y + rect.h, other.y + other.h) - Math.max(rect.y, other.y),
          );
          overlapArea += xOverlap * yOverlap;
        }
        if (overlapArea === 0) {
          chosen = rect;
          break;
        }
        if (!fallback || overlapArea < fallback.overlap) fallback = { rect, overlap: overlapArea };
      }
      if (!chosen && fallback) chosen = fallback.rect;
      if (!chosen) continue;
      labels.push(chosen);
      placed.push({ x, y, text, rect: chosen });
    }

    for (const { x, y, text, rect } of placed) {
      const anchorX = clamp(x, rect.x + 4, rect.x + rect.w - 4);
      const anchorY = y < rect.y ? rect.y : rect.y + rect.h;
      ctx.strokeStyle = 'rgba(101,174,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(anchorX, anchorY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#69b4ff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,18,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
      ctx.fillStyle = 'rgba(6,10,16,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(101,174,255,0.32)';
      ctx.stroke();

      ctx.fillStyle = '#a9d2ff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, rect.x + 6, rect.y + rect.h / 2 + 0.5);
    }
  }

  private drawLabels(ctx: CanvasRenderingContext2D): void {
    const min = this.settings.freqMin;
    const max = this.effectiveMaxFreq();
    const ticks = visibleFrequencyTicks(min, max);
    ctx.font = `9px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const tick of ticks) {
      const label = axisFrequencyLabel(tick);
      if (!label) continue;
      const x = clamp(
        this.plotX + frequencyToX(tick, min, max, this.plotW),
        this.plotX + 8,
        this.plotX + this.plotW - 8,
      );
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.fillText(label, x, this.cssH - 15);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = `8.5px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('Hz', this.plotX + this.plotW, this.cssH - 3);
  }

  private drawEmptyState(ctx: CanvasRenderingContext2D): void {
    const centerX = this.plotX + this.plotW / 2;
    const centerY = this.spectroTop + this.spectroH * 0.5;
    const message =
      this.source === 'file'
        ? '按播放开始分析'
        : this.source === 'mic'
          ? '正在等待麦克风数据…'
          : '点击麦克风或导入音频开始';
    ctx.font = `11px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(message, centerX, centerY);
    ctx.font = `9px ${MONO}`;
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillText('本地分析 · 不上传', centerX, centerY + 18);
  }
}
