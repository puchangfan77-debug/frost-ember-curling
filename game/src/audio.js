// All sound is synthesised with WebAudio — no audio files, nothing to
// load. A low rumble follows a sliding stone, collisions clack like
// granite, sweeping swishes, and scoring ends ring a soft chime.

let context = null;
let master = null;
let rumbleGain = null;
let rumbleFilter = null;
let muted = false;

function ensureContext() {
  if (context) return context;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(context.destination);

  // Looping filtered noise = the stone's rumble on pebbled ice.
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04; // brownish noise
    data[i] = last * 3.2;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  rumbleFilter = context.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 240;
  rumbleGain = context.createGain();
  rumbleGain.gain.value = 0;
  source.connect(rumbleFilter).connect(rumbleGain).connect(master);
  source.start();
  return context;
}

export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}

export function isMuted() {
  return muted;
}

// Called every frame with the fastest stone's speed (0 when still).
export function setRumble(speed) {
  if (!context || !rumbleGain) return;
  const level = Math.min(0.5, speed * 0.16);
  rumbleGain.gain.setTargetAtTime(level, context.currentTime, 0.08);
  rumbleFilter.frequency.setTargetAtTime(180 + speed * 130, context.currentTime, 0.1);
}

function noiseBurst(duration, filterType, frequency, gainValue) {
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.value = gainValue;
  source.connect(filter).connect(gain).connect(master);
  source.start();
}

function tone(frequency, duration, gainValue, delay = 0, type = 'sine') {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainValue, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export function playClack(strength) {
  const level = Math.min(1, 0.25 + strength * 0.45);
  noiseBurst(0.07, 'bandpass', 1900, 0.5 * level);
  tone(620 + Math.random() * 120, 0.09, 0.12 * level, 0, 'triangle');
}

export function playRelease() {
  noiseBurst(0.25, 'lowpass', 500, 0.18);
}

export function playSweepSwish() {
  noiseBurst(0.16, 'bandpass', 3200, 0.05);
}

export function playScore(points) {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < Math.min(points + 1, notes.length); i++) {
    tone(notes[i], 0.55, 0.14, i * 0.11, 'triangle');
  }
}

export function playBlank() {
  tone(392, 0.4, 0.1, 0, 'triangle');
  tone(329.63, 0.5, 0.1, 0.14, 'triangle');
}

export function playClick() {
  tone(880, 0.06, 0.06, 0, 'triangle');
}
