import { useSyncExternalStore } from "react";

// Short TV sounds made with Web Audio, so nothing is downloaded. Off until someone turns them on.
export type SoundName = "click" | "static" | "clunk";

let enabled = false;
let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;
const listeners = new Set<() => void>();

function getContext() {
  context ??= new AudioContext();
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  }
  return context;
}

function burst(at: number, length: number, volume: number, type: BiquadFilterType, frequency: number) {
  const audio = getContext();
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = noise;
  filter.type = type;
  filter.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at);
  source.stop(at + length);
}

function thud(at: number, from: number, to: number, volume: number) {
  const audio = getContext();
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + 0.12);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  tone.connect(gain).connect(audio.destination);
  tone.start(at);
  tone.stop(at + 0.18);
}

export function playSound(name: SoundName) {
  if (!enabled) return;
  const now = getContext().currentTime;
  if (name === "click") {
    burst(now, 0.03, 0.18, "highpass", 2200);
  } else if (name === "static") {
    burst(now, 0.03, 0.18, "highpass", 2200);
    burst(now + 0.02, 0.3, 0.09, "bandpass", 3200);
  } else {
    // Two mechanical knocks: the tape drops, then the heads engage.
    thud(now, 150, 60, 0.3);
    burst(now, 0.05, 0.16, "lowpass", 900);
    thud(now + 0.17, 110, 45, 0.24);
    burst(now + 0.17, 0.07, 0.12, "lowpass", 1400);
  }
}

export function setSoundEnabled(next: boolean) {
  enabled = next;
  if (next) {
    void getContext().resume();
    playSound("click");
  }
  listeners.forEach((listener) => listener());
}

export function useSoundEnabled() {
  return useSyncExternalStore((onChange) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }, () => enabled, () => false);
}
