import { audio } from "./sfx";

/**
 * Własna muzyczka do wyścigu, składana na żywo z oscylatorów: bas, arpeggio, melodia i perkusja
 * w stylu automatów z salonu gier. Progresja Am–F–C–G; na ostatnim okrążeniu szybciej i gęściej.
 * Planowanie z wyprzedzeniem na zegarze Web Audio, więc rytm się nie rozjeżdża.
 */

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);
// akordy jako półtony od A4: Am, F, C, G
const CHORDS = [
  [0, 3, 7],
  [-4, 0, 3],
  [3, 7, 10],
  [-2, 2, 5],
];
const BASS = [-24, -28, -21, -26];
// melodia: 16 kroków na takt, null = pauza
const LEAD = [
  [12, null, 15, null, 19, null, 15, 12, null, 10, 12, null, 15, null, 12, null],
  [8, null, 12, null, 15, null, 12, 8, null, 7, 8, null, 12, null, 15, null],
  [15, null, 19, null, 22, null, 19, 15, null, 14, 15, null, 19, null, 22, 24],
  [14, null, 17, null, 22, null, 17, 14, null, 12, 14, null, 17, 19, 22, null],
];

let timer = 0;
let master: GainNode | null = null;
let step = 0;
let nextTime = 0;
let tempo = 138;
let intense = false;

function voice(ctx: AudioContext, out: AudioNode, frequency: number, at: number, length: number, type: OscillatorType, volume: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

function kick(ctx: AudioContext, out: AudioNode, at: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.frequency.setValueAtTime(150, at);
  oscillator.frequency.exponentialRampToValueAtTime(42, at + 0.12);
  gain.gain.setValueAtTime(0.9, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  oscillator.connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + 0.25);
}

let noiseBuffer: AudioBuffer | null = null;
function hiss(ctx: AudioContext, out: AudioNode, at: number, length: number, volume: number, cutoff: number) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(at);
  source.stop(at + length);
}

function schedule(ctx: AudioContext, out: AudioNode, index: number, at: number) {
  const sixteenth = 60 / tempo / 4;
  const bar = Math.floor(index / 16) % 4;
  const beat = index % 16;
  const chord = CHORDS[bar]!;

  // perkusja: stopa na raz i trzy (w finiszu na każdą ćwierćnutę), werbel na dwa i cztery, hi-hat co ósemkę albo szesnastkę
  if (beat % 8 === 0 || (intense && beat % 4 === 0)) kick(ctx, out, at);
  if (beat === 4 || beat === 12) hiss(ctx, out, at, 0.16, 0.35, 1200);
  if (beat % 2 === 0 || intense) hiss(ctx, out, at, 0.04, beat % 4 === 2 ? 0.16 : 0.08, 7000);

  // bas: ósemki z oktawą
  if (beat % 2 === 0) voice(ctx, out, NOTE(BASS[bar]! + (beat % 4 === 2 ? 12 : 0)), at, sixteenth * 1.8, "triangle", 0.32);

  // arpeggio z akordu, wysoko i cicho
  const arp = chord[beat % 3]! + 12 + (beat % 6 >= 3 ? 12 : 0);
  voice(ctx, out, NOTE(arp), at, sixteenth * 0.9, "square", intense ? 0.05 : 0.035);

  // melodia
  const lead = LEAD[bar]![beat];
  if (lead !== null && lead !== undefined) voice(ctx, out, NOTE(lead), at, sixteenth * 1.7, "sawtooth", intense ? 0.06 : 0.045);
}

export const music = {
  start() {
    const ctx = audio();
    if (!ctx || timer) return;
    master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.4);
    master.connect(ctx.destination);
    step = 0;
    tempo = 138;
    intense = false;
    nextTime = ctx.currentTime + 0.05;
    timer = window.setInterval(() => {
      if (!master) return;
      while (nextTime < ctx.currentTime + 0.12) {
        schedule(ctx, master, step, nextTime);
        nextTime += 60 / tempo / 4;
        step += 1;
      }
    }, 25);
  },
  /** ostatnie okrążenie: szybciej i gęściej */
  finale() {
    tempo = 158;
    intense = true;
  },
  stop(fade = 0.8) {
    window.clearInterval(timer);
    timer = 0;
    const ctx = audio();
    if (master && ctx) {
      const gain = master;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + fade);
      window.setTimeout(() => gain.disconnect(), fade * 1000 + 100);
    }
    master = null;
  },
};
