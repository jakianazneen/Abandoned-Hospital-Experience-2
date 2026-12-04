import type { SoundId } from "../types/hospital";

/**
 * Procedural sound design.
 *
 * Every sound in the experience is synthesised here with the Web Audio API,
 * rendered once through an OfflineAudioContext and handed to Howler.js as a
 * WAV blob. No external audio files are required, so nothing can 404 and
 * there are no licensing questions.
 */

const SR = 44100;
type Ctx = OfflineAudioContext;
type Rnd = () => number;
type Build = (ctx: Ctx, out: GainNode, rnd: Rnd) => void;

interface Spec {
  seconds: number;
  peak: number;
  /** Crossfade length (seconds) used to make the rendered buffer loop. */
  loopXfade?: number;
  build: Build;
}

let seedCounter = 1897;
const makeRnd = (): Rnd => {
  let s = seedCounter++ * 7919;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const curve = (n: number, fn: (i: number) => number) => {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = fn(i);
  return c;
};

function noise(ctx: Ctx, seconds: number, kind: "white" | "pink" | "brown", rnd: Rnd) {
  const len = Math.ceil(seconds * SR);
  const buf = ctx.createBuffer(1, len, SR);
  const d = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = rnd() * 2 - 1;
    if (kind === "white") {
      d[i] = w;
    } else if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return buf;
}

const noiseSrc = (ctx: Ctx, buf: AudioBuffer) => {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.start(0);
  return s;
};

const osc = (ctx: Ctx, type: OscillatorType, freq: number, start = 0, stop?: number) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.start(start);
  if (stop !== undefined) o.stop(stop);
  return o;
};

const biquad = (
  ctx: Ctx,
  type: BiquadFilterType,
  freq: number,
  q = 0.707,
  gainDb = 0,
) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.gain.value = gainDb;
  return f;
};

const gain = (ctx: Ctx, value = 1) => {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
};

const panner = (ctx: Ctx, pan: number) => {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  return p;
};

/** Connects nodes in series; the last element may be an AudioParam (modulation). */
const chain = (...nodes: [...AudioNode[], AudioNode | AudioParam]) => {
  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i] as AudioNode;
    const to = nodes[i + 1];
    if (to instanceof AudioParam) from.connect(to);
    else from.connect(to as AudioNode);
  }
  return nodes[nodes.length - 1];
};

/** Synthetic room response: exponentially decaying, damped stereo noise. */
function reverb(ctx: Ctx, out: AudioNode, rnd: Rnd, seconds: number, decay: number, wet: number, damp = 3500) {
  const len = Math.ceil(seconds * SR);
  const ir = ctx.createBuffer(2, len, SR);
  const a = 1 - Math.exp((-2 * Math.PI * damp) / SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      y += a * (rnd() * 2 - 1 - y);
      d[i] = y * Math.pow(1 - i / len, decay);
    }
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  const input = gain(ctx, 1);
  chain(input, conv, gain(ctx, wet), out);
  return input;
}

interface BurstOptions {
  type?: BiquadFilterType;
  freq: number;
  q?: number;
  attack?: number;
  decay: number;
  gain: number;
  offset?: number;
}

/** A short filtered noise hit. */
function burst(ctx: Ctx, dest: AudioNode, buf: AudioBuffer, t: number, o: BurstOptions) {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = biquad(ctx, o.type ?? "bandpass", o.freq, o.q ?? 1);
  const g = ctx.createGain();
  const a = o.attack ?? 0.003;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0006, t + a + o.decay);
  chain(s, f, g, dest);
  s.start(t, o.offset ?? 0);
  s.stop(t + a + o.decay + 0.05);
}

/** A pitched low thump (heels, knocks, impacts). */
function thump(ctx: Ctx, dest: AudioNode, t: number, f0: number, f1: number, decay: number, level: number) {
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0006, t + decay);
  chain(o, g, dest);
  o.start(t);
  o.stop(t + decay + 0.05);
}

const SPECS: Record<SoundId, Spec> = {
  wind: {
    seconds: 14,
    peak: 0.75,
    loopXfade: 2.5,
    build(ctx, out, rnd) {
      const layer = (pan: number, phase: number, level: number) => {
        const s = noiseSrc(ctx, noise(ctx, 14, "pink", rnd));
        const bp = biquad(ctx, "bandpass", 360, 0.55);
        bp.frequency.setValueCurveAtTime(
          curve(
            48,
            (i) =>
              340 +
              190 * Math.sin((i / 47) * Math.PI * 4 + phase) +
              70 * Math.sin((i / 47) * Math.PI * 10 + phase * 2) +
              50 * (rnd() - 0.5),
          ),
          0,
          14,
        );
        const g = ctx.createGain();
        g.gain.setValueCurveAtTime(
          curve(
            48,
            (i) =>
              level *
              (0.5 +
                0.26 * Math.sin((i / 47) * Math.PI * 2 + phase) +
                0.13 * Math.sin((i / 47) * Math.PI * 6 + 1) +
                0.1 * (rnd() - 0.5)),
          ),
          0,
          14,
        );
        chain(s, bp, g, panner(ctx, pan), out);
      };
      layer(-0.55, 0.4, 0.9);
      layer(0.55, 2.1, 0.8);

      // A thin howl through the broken frames.
      const hb = biquad(ctx, "bandpass", 820, 16);
      hb.frequency.setValueCurveAtTime(
        curve(48, (i) => 790 + 170 * Math.sin((i / 47) * Math.PI * 4 + 1.4) + 40 * (rnd() - 0.5)),
        0,
        14,
      );
      const hg = ctx.createGain();
      hg.gain.setValueCurveAtTime(
        curve(48, (i) => 0.05 * Math.max(0, 0.4 + Math.sin((i / 47) * Math.PI * 2 - 0.6))),
        0,
        14,
      );
      chain(noiseSrc(ctx, noise(ctx, 14, "white", rnd)), hb, hg, panner(ctx, 0.2), out);

      chain(noiseSrc(ctx, noise(ctx, 14, "brown", rnd)), biquad(ctx, "lowpass", 120, 0.5), gain(ctx, 0.55), out);
    },
  },

  ambience: {
    seconds: 17,
    peak: 0.7,
    loopXfade: 2.5,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 3, 2.2, 0.35, 1800);
      const bus = gain(ctx, 1);
      bus.connect(out);
      for (const [f, a] of [
        [41.2, 0.42],
        [41.9, 0.34],
        [61.7, 0.16],
        [82.9, 0.07],
      ]) {
        chain(osc(ctx, "sine", f), gain(ctx, a), bus);
      }
      chain(noiseSrc(ctx, noise(ctx, 17, "pink", rnd)), biquad(ctx, "lowpass", 480, 0.4), gain(ctx, 0.3), out);
      chain(noiseSrc(ctx, noise(ctx, 17, "white", rnd)), biquad(ctx, "bandpass", 5200, 0.8), gain(ctx, 0.014), out);
      chain(noiseSrc(ctx, noise(ctx, 17, "brown", rnd)), biquad(ctx, "bandpass", 95, 0.9), gain(ctx, 0.5), out);

      // Distant metal settling somewhere in the building.
      for (const [t, f, pan] of [
        [3.6, 187, -0.6],
        [10.4, 143, 0.5],
        [14.2, 233, 0.1],
      ]) {
        const o = osc(ctx, "sine", f, t, t + 3.6);
        o.frequency.setValueAtTime(f, t);
        o.frequency.linearRampToValueAtTime(f * 0.93, t + 3.4);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.045, t + 1.5);
        g.gain.linearRampToValueAtTime(0, t + 3.4);
        chain(o, biquad(ctx, "bandpass", f * 2.02, 5), g, panner(ctx, pan), rv);
      }
    },
  },

  buzz: {
    seconds: 7,
    peak: 0.6,
    loopXfade: 0.4,
    build(ctx, out, rnd) {
      chain(
        osc(ctx, "sawtooth", 100),
        biquad(ctx, "highpass", 140, 0.7),
        biquad(ctx, "lowpass", 2400, 0.7),
        gain(ctx, 0.14),
        out,
      );
      chain(osc(ctx, "sine", 50), gain(ctx, 0.26), out);
      chain(osc(ctx, "sine", 200), gain(ctx, 0.05), out);

      const am = ctx.createGain();
      am.gain.value = 0.5;
      chain(osc(ctx, "square", 100), gain(ctx, 0.5), am.gain);
      chain(noiseSrc(ctx, noise(ctx, 7, "white", rnd)), biquad(ctx, "bandpass", 3600, 1.1), am, gain(ctx, 0.09), out);

      const crack = ctx.createGain();
      chain(noiseSrc(ctx, noise(ctx, 7, "white", rnd)), biquad(ctx, "highpass", 2200, 0.7), crack, gain(ctx, 0.2), out);
      for (let i = 0; i < 12; i++) {
        const t = 0.3 + rnd() * 6.2;
        crack.gain.setValueAtTime(0, t);
        crack.gain.linearRampToValueAtTime(1, t + 0.004);
        crack.gain.linearRampToValueAtTime(0, t + 0.02 + rnd() * 0.07);
      }
    },
  },

  drone: {
    seconds: 13,
    peak: 0.75,
    loopXfade: 2.5,
    build(ctx, out, rnd) {
      const bus = ctx.createGain();
      bus.gain.setValueCurveAtTime(curve(64, (i) => 0.72 + 0.28 * Math.sin((i / 63) * Math.PI * 4)), 0, 13);
      bus.connect(out);
      for (const [f, a] of [
        [36.7, 0.5],
        [55, 0.3],
        [55.7, 0.26],
        [110.6, 0.06],
        [116.9, 0.045],
      ]) {
        chain(osc(ctx, "sine", f), gain(ctx, a), bus);
      }
      const hi = ctx.createGain();
      hi.gain.setValueCurveAtTime(
        curve(64, (i) => 0.012 + 0.012 * (0.5 + 0.5 * Math.sin((i / 63) * Math.PI * 2 - 1.2))),
        0,
        13,
      );
      hi.connect(out);
      chain(osc(ctx, "sine", 466.2), hi);
      chain(osc(ctx, "sine", 493.9), hi);
      chain(osc(ctx, "sine", 932.3), gain(ctx, 0.4), hi);
      chain(noiseSrc(ctx, noise(ctx, 13, "brown", rnd)), biquad(ctx, "lowpass", 90, 0.6), gain(ctx, 0.6), bus);
      chain(noiseSrc(ctx, noise(ctx, 13, "pink", rnd)), biquad(ctx, "bandpass", 240, 2), gain(ctx, 0.05), bus);
    },
  },

  doorCreak: {
    seconds: 3.8,
    peak: 0.85,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 1.8, 2.4, 0.28);

      // Stick-slip friction: a wandering sawtooth through wooden resonances.
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(120, 0);
      const o2 = ctx.createOscillator();
      o2.type = "sawtooth";
      o2.frequency.setValueAtTime(123, 0);
      let t = 0.18;
      while (t < 2.9) {
        const seg = 0.16 + rnd() * 0.3;
        const f = 150 + rnd() * 340;
        o.frequency.setTargetAtTime(f, t, seg * 0.5);
        o2.frequency.setTargetAtTime(f * 1.012, t, seg * 0.5);
        t += seg;
      }
      const am = ctx.createGain();
      am.gain.value = 0.55;
      chain(noiseSrc(ctx, noise(ctx, 3.8, "brown", rnd)), biquad(ctx, "lowpass", 38, 0.7), gain(ctx, 5), am.gain);
      const pre = gain(ctx, 1);
      o.connect(pre);
      o2.connect(pre);
      pre.connect(am);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, 0);
      let te = 0.18;
      while (te < 2.8) {
        const d = 0.22 + rnd() * 0.3;
        env.gain.setTargetAtTime(0.45 + rnd() * 0.55, te, 0.025);
        env.gain.setTargetAtTime(0.04 + rnd() * 0.1, te + d * 0.65, 0.04);
        te += d + rnd() * 0.1;
      }
      env.gain.setTargetAtTime(0, 2.82, 0.05);
      for (const [fr, q, a] of [
        [560, 5, 1],
        [1180, 8, 0.9],
        [2260, 9, 0.65],
        [3500, 7, 0.4],
        [4900, 6, 0.2],
      ]) {
        chain(am, biquad(ctx, "bandpass", fr, q), gain(ctx, a), env);
      }
      env.connect(out);
      env.connect(rv);
      o.start(0);
      o2.start(0);

      const w = noise(ctx, 1, "white", rnd);
      burst(ctx, out, w, 0.02, { type: "highpass", freq: 900, decay: 0.03, gain: 0.5 });
      thump(ctx, out, 0.02, 140, 70, 0.09, 0.6);
      thump(ctx, rv, 3.02, 70, 38, 0.3, 0.9);
      burst(ctx, rv, w, 3.02, { type: "lowpass", freq: 260, decay: 0.18, gain: 0.5 });
    },
  },

  footsteps: {
    seconds: 10,
    peak: 0.8,
    loopXfade: 1.2,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.8, 2.4, 0.55, 2600);
      const bus = gain(ctx, 1);
      chain(bus, biquad(ctx, "lowpass", 2600, 0.6), gain(ctx, 0.85), out);
      bus.connect(rv);
      const w = noise(ctx, 1.5, "white", rnd);
      for (const t0 of [0.25, 1.4, 2.52, 3.66, 4.78, 5.93, 7.02, 8.17]) {
        const t = t0 + (rnd() - 0.5) * 0.06;
        const v = 0.72 + rnd() * 0.28;
        const p = panner(ctx, (rnd() - 0.5) * 0.3);
        p.connect(bus);
        thump(ctx, p, t, 98 + rnd() * 18, 46, 0.17, v);
        burst(ctx, p, w, t, { freq: 620 + rnd() * 420, q: 1.1, decay: 0.07, gain: v * 0.55, offset: rnd() });
        burst(ctx, p, w, t + 0.1 + rnd() * 0.04, {
          freq: 1500 + rnd() * 500,
          q: 1.4,
          decay: 0.045,
          gain: v * 0.26,
          offset: rnd(),
        });
      }
    },
  },

  heartbeat: {
    seconds: 0.65,
    peak: 0.9,
    build(ctx, out, rnd) {
      const lp = biquad(ctx, "lowpass", 240, 0.7);
      lp.connect(out);
      const n = noise(ctx, 0.4, "brown", rnd);
      thump(ctx, lp, 0.01, 72, 40, 0.13, 1);
      burst(ctx, lp, n, 0.01, { type: "lowpass", freq: 150, decay: 0.09, gain: 0.6 });
      thump(ctx, lp, 0.27, 84, 48, 0.1, 0.72);
      burst(ctx, lp, n, 0.27, { type: "lowpass", freq: 170, decay: 0.07, gain: 0.4 });
    },
  },

  beep: {
    seconds: 0.3,
    peak: 0.5,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 0.7, 2.5, 0.14, 4000);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(1, 0.005);
      g.gain.setValueAtTime(1, 0.1);
      g.gain.linearRampToValueAtTime(0, 0.135);
      chain(osc(ctx, "sine", 940), g);
      chain(osc(ctx, "sine", 1880), gain(ctx, 0.12), g);
      g.connect(out);
      g.connect(rv);
    },
  },

  flatline: {
    seconds: 3.8,
    peak: 0.45,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 1.3, 2.2, 0.18, 4000);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(1, 0.03);
      g.gain.setValueAtTime(1, 3.2);
      g.gain.linearRampToValueAtTime(0, 3.6);
      chain(osc(ctx, "sine", 940), g);
      chain(osc(ctx, "sine", 1880), gain(ctx, 0.1), g);
      chain(osc(ctx, "sine", 2820), gain(ctx, 0.04), g);
      g.connect(out);
      g.connect(rv);
    },
  },

  whisper: {
    seconds: 5.4,
    peak: 0.6,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.2, 2.2, 0.4, 4200);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);
      const n = noise(ctx, 5.4, "white", rnd);
      const s = noiseSrc(ctx, n);
      const formants = [
        [620, 7],
        [1500, 9],
        [2700, 9],
        [3600, 7],
      ].map(([f, q]) => {
        const b = biquad(ctx, "bandpass", f, q);
        s.connect(b);
        return b;
      });
      const sum = gain(ctx, 1);
      formants.forEach((b, i) => chain(b, gain(ctx, [1, 0.9, 0.6, 0.35][i]), sum));
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, 0);
      chain(sum, env, biquad(ctx, "highpass", 420, 0.7), bus);

      const vowels = [
        [420, 1900, 2600, 3400],
        [700, 1150, 2500, 3300],
        [340, 2100, 2900, 3600],
        [560, 1650, 2550, 3400],
        [480, 900, 2450, 3300],
      ];
      let t = 0.25;
      let syllables = 0;
      while (t < 4.7) {
        const v = vowels[Math.floor(rnd() * vowels.length)];
        formants.forEach((b, i) => b.frequency.setTargetAtTime(v[i], t, 0.018));
        const len = 0.11 + rnd() * 0.17;
        env.gain.setTargetAtTime(0.5 + rnd() * 0.5, t, 0.015);
        env.gain.setTargetAtTime(0.04, t + len * 0.7, 0.025);
        if (rnd() < 0.4) {
          burst(ctx, bus, n, t + len * 0.8, {
            type: "highpass",
            freq: 4800,
            attack: 0.02,
            decay: 0.09,
            gain: 0.1 + rnd() * 0.08,
            offset: rnd() * 2,
          });
        }
        t += len + 0.02 + rnd() * 0.07;
        if (++syllables % 6 === 0) {
          env.gain.setTargetAtTime(0, t, 0.05);
          t += 0.3 + rnd() * 0.35;
        }
      }
      env.gain.setTargetAtTime(0, 4.75, 0.08);
    },
  },

  scratch: {
    seconds: 4.4,
    peak: 0.65,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 1.5, 2.5, 0.25, 5000);
      const n = noise(ctx, 4.4, "white", rnd);
      let t = 0.1;
      while (t < 3.7) {
        const len = 0.28 + rnd() * 0.5;
        const up = rnd() < 0.6;
        const f0 = 1500 + rnd() * 900;
        const f1 = 3000 + rnd() * 1800;
        const s = ctx.createBufferSource();
        s.buffer = n;
        const bp = biquad(ctx, "bandpass", f0, 2.4);
        bp.frequency.setValueAtTime(up ? f0 : f1, t);
        bp.frequency.exponentialRampToValueAtTime(up ? f1 : f0, t + len);
        const am = ctx.createGain();
        am.gain.value = 0.55;
        chain(osc(ctx, "sawtooth", 38 + rnd() * 40, t, t + len + 0.1), gain(ctx, 0.45), am.gain);
        const g = ctx.createGain();
        const a = 0.6 + rnd() * 0.4;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + 0.05);
        g.gain.setValueAtTime(a, t + len - 0.08);
        g.gain.linearRampToValueAtTime(0, t + len);
        chain(s, bp, am, g, panner(ctx, (rnd() - 0.5) * 1.2), out);
        g.connect(rv);
        s.start(t, rnd() * 0.2);
        s.stop(t + len + 0.05);
        burst(ctx, out, n, t, { freq: 700, q: 1.2, attack: 0.04, decay: len, gain: 0.18 });
        t += len + 0.06 + rnd() * 0.3;
      }
    },
  },

  knock: {
    seconds: 2.4,
    peak: 0.8,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 1.9, 2.3, 0.4, 2200);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);
      const w = noise(ctx, 1, "white", rnd);
      for (const t of [0.05, 0.52, 0.98]) {
        thump(ctx, bus, t, 150, 92, 0.07, 0.85);
        burst(ctx, bus, w, t, { freq: 380, q: 2.4, decay: 0.06, gain: 0.7, offset: rnd() * 0.5 });
        burst(ctx, bus, w, t, { type: "highpass", freq: 1800, decay: 0.012, gain: 0.2, offset: rnd() * 0.5 });
      }
    },
  },

  pound: {
    seconds: 2.8,
    peak: 0.9,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.2, 2.2, 0.45, 2200);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);
      const w = noise(ctx, 1, "white", rnd);
      for (const t of [0.03, 0.19, 0.34, 0.52, 0.69, 0.9, 1.12, 1.3]) {
        const v = 0.75 + rnd() * 0.25;
        thump(ctx, bus, t, 108, 66, 0.09, v);
        burst(ctx, bus, w, t, { freq: 270, q: 2.2, decay: 0.07, gain: v * 0.8, offset: rnd() * 0.5 });
        burst(ctx, bus, w, t + 0.015, { freq: 950, q: 5, decay: 0.05, gain: v * 0.3, offset: rnd() * 0.5 });
      }
    },
  },

  impact: {
    seconds: 3.4,
    peak: 0.9,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.8, 2.2, 0.4, 2400);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);
      thump(ctx, bus, 0, 62, 27, 1.5, 1);
      burst(ctx, bus, noise(ctx, 1, "white", rnd), 0, { type: "lowpass", freq: 320, decay: 0.5, gain: 0.9 });
      for (const [f, d, a] of [
        [311, 1.2, 0.22],
        [523, 0.9, 0.18],
        [811, 0.7, 0.14],
        [1270, 0.5, 0.1],
        [1930, 0.35, 0.06],
      ]) {
        const o = osc(ctx, "sine", f);
        const g = ctx.createGain();
        g.gain.setValueAtTime(a, 0);
        g.gain.exponentialRampToValueAtTime(0.0006, d);
        chain(o, g, bus);
      }
    },
  },

  jumpscare: {
    seconds: 3.6,
    peak: 0.95,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.6, 2.2, 0.35, 5000);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);

      // A dissonant cluster of saws, bending upward.
      const shaper = ctx.createWaveShaper();
      const shape = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) shape[i] = Math.tanh((i / 512 - 1) * 3.2);
      shaper.curve = shape;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, 0);
      env.gain.linearRampToValueAtTime(1, 0.012);
      env.gain.setValueAtTime(1, 0.95);
      env.gain.exponentialRampToValueAtTime(0.001, 2.6);
      for (const f of [233.1, 246.9, 277.2, 311.1, 349.2, 466.2, 493.9]) {
        const o = osc(ctx, "sawtooth", f);
        o.frequency.setValueAtTime(f * 0.72, 0);
        o.frequency.exponentialRampToValueAtTime(f * 1.18, 0.22);
        o.frequency.exponentialRampToValueAtTime(f * 1.06, 2.4);
        chain(osc(ctx, "sine", 6 + rnd() * 5), gain(ctx, f * 0.02), o.frequency);
        chain(o, gain(ctx, 0.16), shaper);
      }
      chain(shaper, biquad(ctx, "highpass", 180, 0.7), biquad(ctx, "lowpass", 6200, 0.7), env, bus);

      // Shriek on top.
      for (const f of [1244.5, 1318.5, 1864.7]) {
        const o = osc(ctx, "sawtooth", f);
        o.frequency.setValueAtTime(f * 0.8, 0);
        o.frequency.exponentialRampToValueAtTime(f * 1.5, 0.5);
        chain(o, biquad(ctx, "bandpass", 2400, 1.2), gain(ctx, 0.1), env);
      }

      const w = noise(ctx, 1.5, "white", rnd);
      burst(ctx, bus, w, 0, { freq: 2600, q: 0.6, attack: 0.004, decay: 0.7, gain: 0.9 });
      burst(ctx, bus, w, 0, { type: "lowpass", freq: 180, decay: 0.5, gain: 0.8 });
      thump(ctx, bus, 0, 70, 28, 1.6, 1);
      for (const [f, d, a] of [
        [311, 1.1, 0.25],
        [523, 0.9, 0.2],
        [811, 0.7, 0.16],
        [1270, 0.5, 0.12],
      ]) {
        const o = osc(ctx, "sine", f);
        const g = ctx.createGain();
        g.gain.setValueAtTime(a, 0);
        g.gain.exponentialRampToValueAtTime(0.0006, d);
        chain(o, g, bus);
      }
    },
  },

  sting: {
    seconds: 4,
    peak: 0.5,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 2.8, 2, 0.55, 5000);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(1, 1.1);
      g.gain.setValueAtTime(1, 1.7);
      g.gain.exponentialRampToValueAtTime(0.0008, 3.8);
      for (const f of [1244.5, 1318.5, 1396.9, 1864.7, 2093]) {
        const o = osc(ctx, "sine", f);
        chain(osc(ctx, "sine", 4.5 + rnd() * 2), gain(ctx, f * 0.004), o.frequency);
        chain(o, gain(ctx, 0.2), g);
      }
      chain(g, gain(ctx, 0.5), out);
      g.connect(rv);
      const sub = ctx.createGain();
      sub.gain.setValueAtTime(0, 0);
      sub.gain.linearRampToValueAtTime(0.5, 1.3);
      sub.gain.linearRampToValueAtTime(0, 3.4);
      chain(osc(ctx, "sine", 49), sub, out);
      const air = ctx.createGain();
      air.gain.setValueAtTime(0, 0);
      air.gain.linearRampToValueAtTime(0.05, 1.2);
      air.gain.linearRampToValueAtTime(0, 3.2);
      chain(noiseSrc(ctx, noise(ctx, 4, "white", rnd)), biquad(ctx, "bandpass", 3000, 2), air, out);
    },
  },

  rattle: {
    seconds: 1.4,
    peak: 0.6,
    build(ctx, out, rnd) {
      const rv = reverb(ctx, out, rnd, 1.1, 2.6, 0.28, 3500);
      const bus = gain(ctx, 1);
      bus.connect(out);
      bus.connect(rv);
      const w = noise(ctx, 1.5, "white", rnd);
      let t = 0.02;
      for (let i = 0; i < 7; i++) {
        const v = 0.5 + rnd() * 0.5;
        burst(ctx, bus, w, t, { type: "highpass", freq: 1500, decay: 0.02, gain: v * 0.6, offset: rnd() });
        for (const f of [1180, 2310, 3720]) {
          burst(ctx, bus, w, t, { freq: f * (0.97 + rnd() * 0.06), q: 14, decay: 0.07, gain: v * 0.5, offset: rnd() });
        }
        thump(ctx, bus, t, 170, 110, 0.05, v * 0.35);
        t += 0.06 + rnd() * 0.07;
      }
      thump(ctx, bus, t + 0.05, 120, 70, 0.12, 0.6);
    },
  },

  paper: {
    seconds: 1,
    peak: 0.4,
    build(ctx, out, rnd) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      let t = 0.01;
      while (t < 0.85) {
        g.gain.setValueAtTime(0.02, t);
        g.gain.linearRampToValueAtTime(0.25 + rnd() * 0.6, t + 0.008 + rnd() * 0.02);
        g.gain.linearRampToValueAtTime(0.05, t + 0.03 + rnd() * 0.05);
        t += 0.03 + rnd() * 0.06;
      }
      chain(noiseSrc(ctx, noise(ctx, 1, "white", rnd)), biquad(ctx, "highpass", 2400, 0.7), g, gain(ctx, 0.5), out);
    },
  },

  clunk: {
    seconds: 0.8,
    peak: 0.7,
    build(ctx, out, rnd) {
      const w = noise(ctx, 0.6, "white", rnd);
      thump(ctx, out, 0.01, 130, 60, 0.09, 1);
      burst(ctx, out, w, 0.01, { type: "highpass", freq: 1200, decay: 0.015, gain: 0.6 });
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0.03);
      g.gain.linearRampToValueAtTime(0.35, 0.04);
      g.gain.setValueAtTime(0.35, 0.2);
      g.gain.linearRampToValueAtTime(0, 0.26);
      chain(osc(ctx, "sawtooth", 100), biquad(ctx, "bandpass", 900, 0.8), g, out);
    },
  },

  hiss: {
    seconds: 2.9,
    peak: 0.45,
    build(ctx, out, rnd) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(1, 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, 2.8);
      chain(
        noiseSrc(ctx, noise(ctx, 2.9, "white", rnd)),
        biquad(ctx, "highpass", 2600, 0.7),
        biquad(ctx, "peaking", 6200, 1.2, 6),
        g,
        out,
      );
    },
  },

  roll: {
    seconds: 3.2,
    peak: 0.5,
    build(ctx, out, rnd) {
      const am = ctx.createGain();
      am.gain.value = 0.6;
      chain(osc(ctx, "sine", 4.4), gain(ctx, 0.4), am.gain);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(1, 0.5);
      g.gain.setValueAtTime(1, 2.4);
      g.gain.linearRampToValueAtTime(0, 3.1);
      chain(noiseSrc(ctx, noise(ctx, 3.2, "brown", rnd)), biquad(ctx, "bandpass", 170, 1.1), am, g, gain(ctx, 1.6), out);
      const sq = ctx.createGain();
      sq.gain.setValueAtTime(0, 0);
      for (let t = 0.5; t < 2.7; t += 0.45) {
        sq.gain.setValueAtTime(0, t);
        sq.gain.linearRampToValueAtTime(0.03, t + 0.05);
        sq.gain.linearRampToValueAtTime(0, t + 0.16);
      }
      const o = osc(ctx, "sine", 1750);
      o.frequency.setValueCurveAtTime(curve(40, (i) => 1750 + 120 * Math.sin(i * 0.9)), 0, 3.2);
      chain(o, sq, out);
    },
  },
};

function encodeWav(channels: Float32Array[], scale: number) {
  const frames = channels[0].length;
  const ch = channels.length;
  const buffer = new ArrayBuffer(44 + frames * ch * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + frames * ch * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, frames * ch * 2, true);
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      const sample = clamp01(channels[c][i] * scale * 0.5 + 0.5) * 2 - 1;
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function render(spec: Spec): Promise<Blob> {
  const ctx = new OfflineAudioContext(2, Math.ceil(spec.seconds * SR), SR);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  spec.build(ctx, out, makeRnd());
  const buffer = await ctx.startRendering();
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];

  let length = buffer.length;
  if (spec.loopXfade) {
    const xf = Math.floor(spec.loopXfade * SR);
    length = buffer.length - xf;
    for (const data of channels) {
      for (let i = 0; i < xf; i++) {
        const a = i / xf;
        data[i] = data[i] * Math.sin((a * Math.PI) / 2) + data[length + i] * Math.cos((a * Math.PI) / 2);
      }
    }
  }

  let peak = 0;
  for (const data of channels) {
    for (let i = 0; i < length; i++) {
      const v = Math.abs(data[i]);
      if (v > peak) peak = v;
    }
  }
  const trimmed = channels.map((data) => data.subarray(0, length));
  return encodeWav(trimmed, (spec.peak || 0.8) / (peak || 1));
}

export const SOUND_IDS = Object.keys(SPECS) as SoundId[];

export async function renderAllSounds(onProgress?: (progress: number) => void) {
  const result = new Map<SoundId, string>();
  let done = 0;
  for (let i = 0; i < SOUND_IDS.length; i += 3) {
    const batch = SOUND_IDS.slice(i, i + 3);
    const blobs = await Promise.all(batch.map((id) => render(SPECS[id])));
    batch.forEach((id, index) => result.set(id, URL.createObjectURL(blobs[index])));
    done += batch.length;
    onProgress?.(done / SOUND_IDS.length);
  }
  return result;
}
