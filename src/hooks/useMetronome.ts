import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BPM_MAX,
  BPM_MIN,
  DEFAULT_SECONDS,
  SECONDS_MAX,
  SECONDS_MIN,
  clampSeconds,
  secondsToBpm,
  type MetronomeSound,
  type MetronomeUnit,
} from '../lib/audio/metronome';
import { t } from '../lib/i18n';

const LOOKAHEAD_SECONDS = 0.1;
const SCHEDULER_INTERVAL_MS = 25;

export function useMetronome() {
  const [unit, setUnit] = useState<MetronomeUnit>('bpm');
  const [secondsPerBeat, setSecondsPerBeatState] = useState(DEFAULT_SECONDS);
  const [sound, setSound] = useState<MetronomeSound>('wood');
  const [isRunning, setIsRunning] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const contextRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);
  const intervalRef = useRef<number | null>(null);
  const pulseTimersRef = useRef<number[]>([]);
  const nextBeatRef = useRef(0);
  const startingRef = useRef(false);
  const secondsRef = useRef(secondsPerBeat);
  const soundRef = useRef(sound);
  const runningRef = useRef(false);

  useEffect(() => {
    secondsRef.current = secondsPerBeat;
  }, [secondsPerBeat]);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const ensureContext = useCallback(async (): Promise<AudioContext> => {
    if (!contextRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor)
        throw new Error(
          t('This browser does not support Web Audio.', '当前浏览器不支持 Web Audio。'),
        );
      const context = new Ctor();
      const master = context.createGain();
      master.gain.value = 0.42;
      master.connect(context.destination);

      // A short noise burst is reused for the click preset.
      const noiseLength = Math.round(context.sampleRate * 0.06);
      const noise = context.createBuffer(1, noiseLength, context.sampleRate);
      const channel = noise.getChannelData(0);
      for (let i = 0; i < channel.length; i += 1) {
        channel[i] = Math.random() * 2 - 1;
      }

      contextRef.current = context;
      masterRef.current = master;
      noiseRef.current = noise;
    }
    if (contextRef.current.state === 'suspended') await contextRef.current.resume();
    return contextRef.current;
  }, []);

  const playSound = useCallback((preset: MetronomeSound, when: number) => {
    const context = contextRef.current;
    const master = masterRef.current;
    const noise = noiseRef.current;
    if (!context || !master) return;

    if (preset === 'click' && noise) {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1900;
      filter.Q.value = 0.8;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.75, when + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.035);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(when);
      source.stop(when + 0.06);
      return;
    }

    if (preset === 'wood') {
      const body = context.createOscillator();
      const bodyGain = context.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(210, when);
      body.frequency.exponentialRampToValueAtTime(145, when + 0.07);
      bodyGain.gain.setValueAtTime(0.0001, when);
      bodyGain.gain.exponentialRampToValueAtTime(0.36, when + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
      body.connect(bodyGain);
      bodyGain.connect(master);
      body.start(when);
      body.stop(when + 0.09);

      const tone = context.createOscillator();
      const toneGain = context.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(1320, when);
      tone.frequency.exponentialRampToValueAtTime(720, when + 0.055);
      toneGain.gain.setValueAtTime(0.0001, when);
      toneGain.gain.exponentialRampToValueAtTime(0.82, when + 0.002);
      toneGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
      tone.connect(toneGain);
      toneGain.connect(master);
      tone.start(when);
      tone.stop(when + 0.12);
      return;
    }

    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(1320, when);
    tone.frequency.exponentialRampToValueAtTime(1180, when + 0.04);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.55, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.065);
    tone.connect(gain);
    gain.connect(master);
    tone.start(when);
    tone.stop(when + 0.08);
  }, []);

  const clearPulseTimers = useCallback(() => {
    for (const timer of pulseTimersRef.current) window.clearTimeout(timer);
    pulseTimersRef.current = [];
  }, []);

  const schedulePulse = useCallback((when: number) => {
    const context = contextRef.current;
    if (!context) return;
    const delay = Math.max(0, (when - context.currentTime) * 1000);
    const timer = window.setTimeout(() => {
      pulseTimersRef.current = pulseTimersRef.current.filter((item) => item !== timer);
      if (runningRef.current) setPulse((value) => value + 1);
    }, delay);
    pulseTimersRef.current.push(timer);
  }, []);

  const start = useCallback(async () => {
    if (runningRef.current || startingRef.current) return;
    startingRef.current = true;
    setError(null);
    try {
      const context = await ensureContext();
      const master = masterRef.current;
      if (master) {
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setValueAtTime(0.42, context.currentTime);
      }
      runningRef.current = true;
      setIsRunning(true);
      nextBeatRef.current = context.currentTime + 0.055;

      const scheduler = () => {
        const activeContext = contextRef.current;
        if (!activeContext || !runningRef.current) return;
        while (nextBeatRef.current < activeContext.currentTime + LOOKAHEAD_SECONDS) {
          playSound(soundRef.current, nextBeatRef.current);
          schedulePulse(nextBeatRef.current);
          nextBeatRef.current += secondsRef.current;
        }
      };

      scheduler();
      intervalRef.current = window.setInterval(scheduler, SCHEDULER_INTERVAL_MS);
    } catch (caught) {
      runningRef.current = false;
      setIsRunning(false);
      setError(
        caught instanceof Error
          ? caught.message
          : t('Could not start the metronome.', '无法启动节拍器。'),
      );
    } finally {
      startingRef.current = false;
    }
  }, [ensureContext, playSound, schedulePulse]);

  const stop = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    clearPulseTimers();
    const context = contextRef.current;
    const master = masterRef.current;
    if (context && master) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setValueAtTime(0, context.currentTime);
    }
    setPulse(0);
  }, [clearPulseTimers]);

  const toggle = useCallback(async () => {
    if (runningRef.current) stop();
    else await start();
  }, [start, stop]);

  const setSeconds = useCallback((value: number) => {
    const next = clampSeconds(value);
    secondsRef.current = next;
    setSecondsPerBeatState(next);
  }, []);

  const setBpm = useCallback((value: number) => {
    const bpm = Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, value)));
    const next = clampSeconds(60 / bpm);
    secondsRef.current = next;
    setSecondsPerBeatState(next);
  }, []);

  const preview = useCallback(
    async (preset: MetronomeSound) => {
      setError(null);
      try {
        const context = await ensureContext();
        const master = masterRef.current;
        if (master) {
          master.gain.cancelScheduledValues(context.currentTime);
          master.gain.setValueAtTime(0.42, context.currentTime);
        }
        playSound(preset, context.currentTime + 0.015);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : t('Could not play this sound.', '无法播放这个音效。'),
        );
      }
    },
    [ensureContext, playSound],
  );

  const selectSound = useCallback(
    (preset: MetronomeSound) => {
      soundRef.current = preset;
      setSound(preset);
      void preview(preset);
    },
    [preview],
  );

  useEffect(() => {
    return () => {
      runningRef.current = false;
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
      for (const timer of pulseTimersRef.current) window.clearTimeout(timer);
      pulseTimersRef.current = [];
      const context = contextRef.current;
      contextRef.current = null;
      masterRef.current = null;
      if (context) context.close().catch(() => {});
    };
  }, []);

  const bpm = secondsToBpm(secondsPerBeat);

  return {
    unit,
    seconds: secondsPerBeat,
    bpm,
    sound,
    isRunning,
    pulse,
    error,
    secondsMin: SECONDS_MIN,
    secondsMax: SECONDS_MAX,
    bpmMin: BPM_MIN,
    bpmMax: BPM_MAX,
    setUnit,
    setSeconds,
    setBpm,
    selectSound,
    toggle,
    start,
    stop,
    preview,
  };
}
