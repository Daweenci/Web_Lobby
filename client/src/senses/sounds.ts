import { t, type TranslationKey } from '@/i18n';
import { audio, output } from './tone';

// Die Klänge für den Rhythmus, im Browser erzeugt. Alle kurz und mit klarem Anfang,
// damit man genau hört, wann sie kommen. Namen wie in senses/rhythm.go.

const SOUND_KEYS: Record<string, TranslationKey> = {
  woodblock: 'senses.sound.woodblock',
  click: 'senses.sound.click',
  drum: 'senses.sound.drum',
  bell: 'senses.sound.bell',
  clap: 'senses.sound.clap',
};

export const soundName = (sound: string | undefined, tr: (key: TranslationKey) => string = t) =>
  tr((sound && SOUND_KEYS[sound]) || 'senses.sound.default');

let noise: AudioBuffer | null = null;
function noiseBuffer(ctx: AudioContext) {
  if (noise) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

// Hüllkurve: sofort laut, dann exponentiell leiser
function envelope(ctx: AudioContext, at: number, peak: number, decay: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.002);
  gain.gain.setTargetAtTime(0, at + 0.004, decay / 4);
  gain.connect(output());
  return gain;
}

function tone(ctx: AudioContext, at: number, type: OscillatorType, from: number, to: number, glide: number, gain: GainNode, length: number) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + glide);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + length);
  return osc;
}

function burst(ctx: AudioContext, at: number, filter: BiquadFilterType, freq: number, gain: GainNode, length: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  src.connect(f).connect(gain);
  src.start(at);
  src.stop(at + length);
  return src;
}

// Spielt den Klang zur Zeit at (AudioContext-Zeit, Standard: sofort). Gibt die Quellen
// zurück, damit man geplante Klänge wieder abbrechen kann.
export function playSound(name: string | undefined, at?: number): AudioScheduledSourceNode[] {
  const ctx = audio();
  const t = Math.max(at ?? 0, ctx.currentTime);
  switch (name) {
    case 'click':
      return [burst(ctx, t, 'highpass', 2500, envelope(ctx, t, 1.4, 0.03), 0.05)];
    case 'drum':
      return [tone(ctx, t, 'sine', 170, 48, 0.12, envelope(ctx, t, 1.6, 0.3), 0.4)];
    case 'bell': {
      const g = envelope(ctx, t, 0.7, 0.6);
      return [tone(ctx, t, 'sine', 880, 880, 0.01, g, 0.8), tone(ctx, t, 'sine', 2340, 2340, 0.01, envelope(ctx, t, 0.25, 0.25), 0.4)];
    }
    case 'clap': {
      const g = envelope(ctx, t, 1.3, 0.12);
      return [0, 0.012, 0.024].map((d) => burst(ctx, t + d, 'bandpass', 1300, g, 0.15));
    }
    default: // woodblock
      return [tone(ctx, t, 'triangle', 1050, 760, 0.04, envelope(ctx, t, 1, 0.09), 0.15)];
  }
}

// Plant eine ganze Folge: taps in ms ab startMs (Zeit von performance.now()). Gibt eine
// Funktion zurück, die alles noch nicht Gespielte abbricht.
export function playSequence(sound: string | undefined, taps: number[], startMs: number) {
  const ctx = audio();
  const offset = ctx.currentTime - performance.now() / 1000;
  const nodes = taps.flatMap((tap) => {
    const at = (startMs + tap) / 1000 + offset;
    return at < ctx.currentTime - 0.02 ? [] : playSound(sound, at);
  });
  return () => nodes.forEach((n) => { try { n.stop(); } catch { /* schon vorbei */ } });
}
