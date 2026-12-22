import { STORAGE } from "./brand";

/**
 * Dźwięki gier generowane w przeglądarce (Web Audio), bez plików do ściągania.
 * iPhone pozwala grać dopiero po stuknięciu, więc unlock() wołamy przy pierwszej akcji gracza.
 */

const KEY = STORAGE.sound;
let context: AudioContext | null = null;

export const soundOn = () => localStorage.getItem(KEY) !== "off";

export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  if (on) {
    unlock();
    window.setTimeout(() => sfx.chip(), 60);
  } else {
    keepAlive?.pause();
  }
}

/** 0,1 s ciszy jako WAV (8 kHz, 8 bit): odtwarzane w pętli przełącza iPhone'a w tryb „muzyka”, który ignoruje wyciszenie. */
function silenceUrl(): string {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}
let keepAlive: HTMLAudioElement | null = null;

export function unlock() {
  if (!soundOn()) return;
  // iOS 17+: sesja audio typu „playback” gra mimo przełącznika wyciszenia
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  // starsze iOS: cicha pętla przez element <audio> robi to samo
  if (!keepAlive) {
    keepAlive = new Audio(silenceUrl());
    keepAlive.loop = true;
    keepAlive.setAttribute("playsinline", "");
  }
  void keepAlive.play().catch(() => {});
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  context ??= new Ctor();
  // iPhone usypia dźwięk po przejściu apki w tło („suspended” albo „interrupted”); budzimy przy każdym stuknięciu
  if (context.state !== "running") void context.resume().catch(() => {});
}

export function audio(): AudioContext | null {
  return ready();
}

function ready(): AudioContext | null {
  if (!soundOn() || !context) return null;
  if (context.state !== "running") {
    void context.resume().catch(() => {});
    return null;
  }
  return context;
}

function tone(frequency: number, duration: number, type: OscillatorType = "square", volume = 0.08, slideTo?: number) {
  const ctx = ready();
  if (!ctx) return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + duration);
}

function noise(duration: number, volume: number, from: number, to: number, attack = 0.01) {
  const ctx = ready();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(from, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

/** Silnik rakiety: buczenie, którego wysokość rośnie z mnożnikiem. */
let engine: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
export const rocketEngine = {
  start() {
    const ctx = ready();
    if (!ctx || engine) return;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    sub.type = "square";
    osc.frequency.value = 70;
    sub.frequency.value = 35;
    filter.type = "lowpass";
    filter.frequency.value = 500;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.4);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(ctx.destination);
    osc.start();
    sub.start();
    engine = { osc, sub, gain, filter };
  },
  update(multiplier: number) {
    const ctx = ready();
    if (!ctx || !engine) return;
    const pitch = 70 * Math.min(6, 1 + Math.log(multiplier) * 1.4);
    engine.osc.frequency.setTargetAtTime(pitch, ctx.currentTime, 0.1);
    engine.sub.frequency.setTargetAtTime(pitch / 2, ctx.currentTime, 0.1);
    engine.filter.frequency.setTargetAtTime(500 + pitch * 6, ctx.currentTime, 0.1);
  },
  stop() {
    const ctx = ready();
    if (!engine) return;
    const current = engine;
    engine = null;
    if (!ctx) return;
    current.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    current.osc.stop(ctx.currentTime + 0.3);
    current.sub.stop(ctx.currentTime + 0.3);
  },
};

export const sfx = {
  tick: () => tone(2400, 0.025, "square", 0.04),
  boom: () => {
    noise(1.4, 0.9, 900, 60, 0.005);
    tone(90, 0.9, "sine", 0.3, 30);
  },
  cash: () => {
    tone(1568, 0.12, "triangle", 0.08);
    window.setTimeout(() => tone(2093, 0.25, "triangle", 0.08), 90);
  },
  card: () => noise(0.09, 0.25, 3500, 1800, 0.003),
  win: () => [523, 659, 784, 1047].forEach((frequency, index) => window.setTimeout(() => tone(frequency, 0.22, "square", 0.05), index * 90)),
  lose: () => [392, 330, 262].forEach((frequency, index) => window.setTimeout(() => tone(frequency, 0.3, "triangle", 0.06), index * 140)),
  beep: () => tone(660, 0.18, "square", 0.07),
  go: () => {
    noise(0.35, 0.5, 2500, 300, 0.005); // strzał startera
    tone(990, 0.35, "square", 0.06);
  },
  boost: () => tone(300, 0.35, "sawtooth", 0.05, 900),
  slip: () => tone(700, 0.4, "triangle", 0.07, 120),
  overtake: () => tone(880, 0.07, "sine", 0.04),
  bell: () => {
    tone(1320, 0.6, "sine", 0.06);
    window.setTimeout(() => tone(1320, 0.6, "sine", 0.05), 220);
  },
  finish: () => {
    noise(2.4, 0.25, 600, 1400, 0.4); // ryk trybun
    [523, 659, 784, 1047].forEach((frequency, index) => window.setTimeout(() => tone(frequency, 0.25, "square", 0.05), index * 110));
  },
  chip: () => tone(1800, 0.05, "triangle", 0.04),
};
