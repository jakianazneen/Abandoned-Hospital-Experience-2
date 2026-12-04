import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import { Glow, useLights } from "../components/Light";
import { useAudio } from "../components/HorrorAudioController";
import { flashlight, useIlluminated } from "../hooks/useFlashlight";
import { SCENES } from "../data/scenes";
import { experience } from "../state/experience";
import type { SceneProps } from "../types/hospital";

const scene = SCENES[2];

/** The glass of the CRT, in percent of the photograph. */
const SCREEN = { x: 39.5, y: 21.3, w: 11.6, h: 14.6 };

const W = 420;
const H = 300;
const RATE = 180;
const WINDOW_S = 2.6;
const N = Math.round(RATE * WINDOW_S);

type Mode = "off" | "boot" | "normal" | "irregular" | "flat" | "message" | "dead";

interface Seq {
  mode: Mode;
  /** Seconds in the current mode. */
  t: number;
  /** Seconds since power-on. */
  total: number;
  /** Trace time already written into the ring buffer. */
  filled: number;
  nextBeat: number;
  lastBeat: number;
  /** Beat-to-beat interval in seconds. */
  rr: number;
  /** 0 = sinus beat, 1 = ectopic beat, 2 = ventricular run. */
  kind: number;
  head: number;
  irreg: number;
  samples: Float32Array;
}

/** [interval, morphology] once the rhythm breaks down. */
const IRREGULAR: Array<[number, number]> = [
  [0.6, 0],
  [0.52, 1],
  [0.78, 0],
  [0.44, 1],
  [0.4, 1],
  [0.62, 0],
  [0.36, 2],
  [0.33, 2],
  [0.31, 2],
  [0.3, 2],
  [0.29, 2],
  [0.28, 2],
];

const gauss = (x: number, c: number, w: number, a: number) =>
  a * Math.exp(-((x - c) * (x - c)) / (2 * w * w));

/** One cardiac complex, `ph` running 0..1 across the beat. */
function complex(ph: number, kind: number): number {
  if (kind === 0) {
    return (
      gauss(ph, 0.14, 0.024, 0.13) -
      gauss(ph, 0.245, 0.008, 0.16) +
      gauss(ph, 0.268, 0.0105, 1) -
      gauss(ph, 0.292, 0.01, 0.24) +
      gauss(ph, 0.5, 0.042, 0.3)
    );
  }
  if (kind === 1) {
    return gauss(ph, 0.3, 0.045, 1.15) - gauss(ph, 0.52, 0.05, 0.55) + gauss(ph, 0.1, 0.03, 0.1);
  }
  return (
    gauss(ph, 0.25, 0.03, 0.3) +
    gauss(ph, 0.4, 0.06, 0.9) -
    gauss(ph, 0.62, 0.05, 0.5) +
    gauss(ph, 0.8, 0.05, 0.3)
  );
}

const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

function drawTrace(ctx: CanvasRenderingContext2D, s: Seq) {
  ctx.fillStyle = "#020905";
  ctx.fillRect(0, 0, W, H);
  const grid = s.mode === "boot" ? Math.min(1, s.t / 0.9) : 1;
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 21) {
    ctx.strokeStyle = `rgba(90,190,130,${(x % 105 === 0 ? 0.22 : 0.09) * grid})`;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 21) {
    ctx.strokeStyle = `rgba(90,190,130,${(y % 105 === 0 ? 0.22 : 0.09) * grid})`;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }

  const mid = H * 0.62;
  const amp = H * 0.36;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#93f5b6";
  ctx.shadowColor = "rgba(70,255,150,0.9)";
  ctx.shadowBlur = 9;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const v = s.samples[(s.head + i) % N];
    const x = (i / (N - 1)) * W;
    const y = mid - v * amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "rgba(147,245,182,0.9)";
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = `500 15px ${MONO}`;
  ctx.fillText("LEAD II", 12, 10);
  ctx.textAlign = "right";
  const hr = s.mode === "normal" || s.mode === "irregular" ? Math.round(60 / s.rr) : 0;
  ctx.fillText("BPM", W - 12, 10);
  ctx.font = `500 34px ${MONO}`;
  ctx.fillText(String(hr), W - 12, 28);
  ctx.textAlign = "left";

  if (s.mode === "boot") {
    ctx.fillStyle = `rgba(190,255,215,${0.3 * (1 - grid)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawWarning(ctx: CanvasRenderingContext2D, t: number, full: boolean) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (Math.floor(t / 0.45) % 2 === 0) {
    ctx.font = `600 30px ${MONO}`;
    ctx.fillStyle = "#dcffe8";
    ctx.shadowColor = "rgba(70,255,150,0.9)";
    ctx.shadowBlur = 10;
    ctx.fillText("WARNING", W / 2, H * 0.3);
    ctx.shadowBlur = 0;
  }
  if (full) {
    ctx.font = `500 21px ${MONO}`;
    ctx.fillStyle = "rgba(147,245,182,0.96)";
    ctx.fillText("PATIENT 13", W / 2, H * 0.52);
    if (t > 1.4) ctx.fillText("HAS LEFT THE ROOM", W / 2, H * 0.65);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
}

/**
 * Scene 02 — the ECG room.
 *
 * The monitor is dead until the flashlight finds it. Then it warms up, traces
 * a sinus rhythm with a heartbeat and a beep on every R-wave, loses the
 * rhythm, flatlines and finally says the one thing a monitor should not know.
 * Sound is triggered from the same loop that draws the trace, so it cannot
 * drift out of sync.
 */
export default function ECGRoom({ active }: SceneProps) {
  const audio = useAudio();
  const lights = useLights([
    { x: 45.3, y: 29, r: 15 },
    { x: 50, y: 63, r: 13 },
  ]);
  const emissiveRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monitorRef = useRef<HTMLButtonElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const started = useRef(false);
  const seq = useRef<Seq>({
    mode: "off",
    t: 0,
    total: 0,
    filled: 0,
    nextBeat: 0,
    lastBeat: -10,
    rr: 0.86,
    kind: 0,
    head: 0,
    irreg: 0,
    samples: new Float32Array(N),
  });

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    const s = seq.current;
    Object.assign(s, {
      mode: "boot",
      t: 0,
      total: 0,
      filled: 0,
      nextBeat: 0.95,
      lastBeat: -10,
      rr: 0.86,
      kind: 0,
      head: 0,
      irreg: 0,
    });
    s.samples.fill(0);
    experience.setFlag("ecg.started");
    audio.play("clunk", { volume: 0.7 });
    gsap.to(emissiveRef.current, { opacity: 1, duration: 0.2 });
    gsap.to(lights[0], { power: 0.5, duration: 0.9, ease: "power2.out" });
    gsap.to(lights[1], { power: 0.2, duration: 0.9, ease: "power2.out" });
  }, [audio, lights]);

  const shutdown = useCallback(() => {
    seq.current.mode = "dead";
    experience.setFlag("ecg.done");
    gsap.to(lights, { power: 0, duration: 0.1 });
    gsap.to(emissiveRef.current, { opacity: 0, duration: 0.08 });
    if (activeRef.current) audio.play("impact", { volume: 0.7 });
    flashlight.flicker(0.9, 0.8);
  }, [audio, lights]);

  useIlluminated(monitorRef, active, start, 0.9);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    return flashlight.onFrame((_light, _now, dt) => {
      const s = seq.current;
      if (s.mode === "off" || s.mode === "dead") return;
      s.t += dt;
      s.total += dt;
      const audible = activeRef.current;

      if (s.mode === "boot" && s.t > 0.9) {
        s.mode = "normal";
        s.t = 0;
      } else if (s.mode === "normal" && s.t > 12) {
        s.mode = "irregular";
        s.t = 0;
        s.irreg = 0;
      } else if (s.mode === "irregular" && s.t > 7.5) {
        s.mode = "flat";
        s.t = 0;
        if (audible) audio.play("flatline", { volume: 0.4 });
      } else if (s.mode === "flat" && s.t > 1.8) {
        s.mode = "message";
        s.t = 0;
        if (audible) {
          audio.play("sting", { volume: 0.55 });
          audio.play("impact", { volume: 0.35, rate: 0.8 });
        }
        flashlight.flicker(1.2, 0.7);
      } else if (s.mode === "message" && s.t > 5.2) {
        shutdown();
        return;
      }

      if ((s.mode === "normal" || s.mode === "irregular") && s.total >= s.nextBeat) {
        s.lastBeat = s.total;
        if (s.mode === "normal") {
          s.rr = 0.86 + (Math.random() - 0.5) * 0.04;
          s.kind = 0;
        } else {
          const [rr, kind] = IRREGULAR[Math.min(s.irreg++, IRREGULAR.length - 1)];
          s.rr = rr;
          s.kind = kind;
        }
        s.nextBeat = s.total + s.rr;
        if (audible) {
          audio.play("heartbeat", { volume: s.kind ? 0.7 : 0.9, rate: s.kind ? 1.2 : 1 });
          audio.play("beep", { volume: 0.3 });
        }
        gsap.fromTo(lights[0], { power: 0.62 }, { power: 0.48, duration: 0.32, overwrite: "auto" });
      }

      const count = Math.min(N, Math.floor((s.total - s.filled) * RATE));
      for (let k = 0; k < count; k++) {
        const ts = s.filled + k / RATE;
        let v = 0;
        if (s.mode === "normal" || s.mode === "irregular") {
          const ph = (ts - s.lastBeat) / s.rr;
          if (ph >= 0 && ph < 1) v = complex(ph, s.kind);
        }
        v += 0.02 * Math.sin(ts * 1.7) + (Math.random() - 0.5) * 0.012;
        s.samples[s.head] = v;
        s.head = (s.head + 1) % N;
      }
      s.filled += count / RATE;

      drawTrace(ctx, s);
      if (s.mode === "flat" || s.mode === "message") drawWarning(ctx, s.t, s.mode === "message");
    });
  }, [audio, lights, shutdown]);

  const monitorClick = () => {
    const s = seq.current;
    if (s.mode === "dead" && experience.flag("ecg.done")) {
      // It still answers.
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) drawWarning(ctx, 2, true);
      audio.play("beep", { volume: 0.3, rate: 0.7 });
      gsap
        .timeline()
        .set(emissiveRef.current, { opacity: 1 })
        .to(lights[0], { power: 0.45, duration: 0.1 }, 0)
        .to(lights[0], { power: 0, duration: 1.2 }, 0.4)
        .to(emissiveRef.current, { opacity: 0, duration: 0.3 }, 0.4);
    } else if (s.mode === "off") {
      audio.play("clunk", { volume: 0.25, rate: 1.7 });
    }
  };

  return (
    <SceneStage
      scene={scene}
      active={active}
      lights={lights}
      glow={
        <div className="ecg-emissive" ref={emissiveRef}>
          <Glow x={45.3} y={28.7} r={10} color="rgba(120,255,170,0.14)" />
          <div
            className="ecg-screen"
            style={{
              left: `${SCREEN.x}%`,
              top: `${SCREEN.y}%`,
              width: `${SCREEN.w}%`,
              height: `${SCREEN.h}%`,
            }}
          >
            <canvas ref={canvasRef} width={W} height={H} aria-hidden="true" />
            <span className="ecg-screen__glass" aria-hidden="true" />
          </div>
        </div>
      }
    >
      <Hotspot
        hotspotRef={monitorRef}
        x={36.6}
        y={18.2}
        w={17}
        h={25.5}
        label="Cardiac monitor"
        onClick={monitorClick}
        marker={false}
      />
      <Hotspot
        x={11}
        y={44}
        w={13.5}
        h={42}
        label="Look through the bedside table"
        onClick={() => experience.set({ record: "monitoring" })}
      />
      <Hotspot
        x={19}
        y={21}
        w={7}
        h={50}
        label="Turn the valve on the oxygen cylinder"
        onClick={() => audio.play("hiss", { volume: 0.5, pan: -0.4 })}
      />
    </SceneStage>
  );
}
