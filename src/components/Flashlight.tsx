import { useEffect, useRef, useState, type RefObject } from "react";
import { flashlight, vnoise, type PracticalLight } from "../hooks/useFlashlight";
import { experience } from "../state/experience";

interface Props {
  active: boolean;
  /** Light sources inside the scene that cut their own holes in the dark. */
  lights?: PracticalLight[];
  /** Element that receives the flashlight custom properties. */
  varsRef: RefObject<HTMLElement | null>;
}

interface Mote {
  u: number;
  v: number;
  z: number;
  r: number;
  a: number;
  ph: number;
  sp: number;
}

/** Irregular, film-like flicker for each kind of practical light. */
function flickerPower(light: PracticalLight, now: number) {
  const calm = experience.get().reduceMotion;
  switch (light.flicker) {
    case "lamp": {
      let v = calm ? 0.93 + 0.07 * vnoise(now * 0.004) : 0.84 + 0.16 * vnoise(now * 0.013);
      if (!calm && vnoise(now * 0.0021 + 7) > 0.9) v *= 0.45;
      return v;
    }
    case "tube": {
      if (calm) return 0.9 + 0.1 * vnoise(now * 0.003);
      const dead = vnoise(now * 0.0016 + 3) > 0.86;
      if (dead) return 0.06;
      return Math.sin(Math.floor(now / 55) * 91.7) > -0.72 ? 1 : 0.3;
    }
    case "surgical":
      return 0.97 + 0.03 * Math.sin(now * 0.05);
    default:
      return 1;
  }
}

/**
 * The darkness and the beam.
 *
 * Everything outside the beam is nearly black. The beam follows the pointer
 * with a little inertia; dust motes only become visible inside it. Lights that
 * belong to the scene (a lamp, a monitor) are cut out of the darkness through
 * the same mask, so they reveal the photograph instead of painting over it.
 */
export default function Flashlight({ active, lights, varsRef }: Props) {
  const darkRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lightsRef = useRef(lights);
  lightsRef.current = lights;
  const [masked] = useState(
    () => typeof CSS !== "undefined" && !!CSS.supports?.("mask-composite", "intersect"),
  );

  useEffect(() => {
    if (!active) return;
    flashlight.start();

    const canvas = canvasRef.current;
    const dark = darkRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !dark || !ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      w = flashlight.viewW;
      h = flashlight.viewH;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    window.addEventListener("resize", resize);

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const motes: Mote[] = Array.from({ length: coarse ? 46 : 120 }, () => ({
      u: Math.random(),
      v: Math.random(),
      z: 0.25 + Math.random() * 0.75,
      r: 0.7 + Math.random() * 2.1,
      a: 0.25 + Math.random() * 0.6,
      ph: Math.random() * 6.28,
      sp: 0.3 + Math.random() * 0.7,
    }));

    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 48;
    const sc = sprite.getContext("2d");
    if (sc) {
      const gradient = sc.createRadialGradient(24, 24, 0, 24, 24, 24);
      gradient.addColorStop(0, "rgba(255,246,226,1)");
      gradient.addColorStop(0.35, "rgba(255,246,226,0.55)");
      gradient.addColorStop(1, "rgba(255,246,226,0)");
      sc.fillStyle = gradient;
      sc.fillRect(0, 0, 48, 48);
    }

    const onMove = (event: PointerEvent) => flashlight.moveTo(event.clientX, event.clientY);
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return;
      const step: Record<string, [number, number]> = {
        w: [0, -0.06],
        s: [0, 0.06],
        a: [-0.06, 0],
        d: [0.06, 0],
      };
      const move = step[event.key.toLowerCase()];
      if (move) flashlight.nudge(move[0], move[1]);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    window.addEventListener("keydown", onKey);

    let lastLights = "";
    const off = flashlight.onFrame((light, now, dt) => {
      const vars = varsRef.current;
      if (!vars) return;
      const beam = light.beamLevel(now);
      const radius = Math.max(3, light.radius * beam);
      vars.style.setProperty("--fx", `${light.x.toFixed(1)}px`);
      vars.style.setProperty("--fy", `${light.y.toFixed(1)}px`);
      vars.style.setProperty("--fr", `${radius.toFixed(1)}px`);
      vars.style.setProperty("--fb", beam.toFixed(3));

      // Practical lights: extra holes in the darkness, in viewport space.
      let lightsCss = "";
      const list = lightsRef.current;
      if (list && list.length) {
        const parts: string[] = [];
        for (const l of list) {
          const power = l.power * flickerPower(l, now);
          if (power <= 0.004) continue;
          const x = light.plateX + (l.x / 100) * light.plateW;
          const y = light.plateY + (l.y / 100) * light.plateH;
          const r = (l.r / 100) * light.plateW;
          const a = 1 - Math.min(1, power);
          const mid = 1 - Math.min(1, power) * 0.62;
          parts.push(
            `radial-gradient(circle ${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgba(0,0,0,${a.toFixed(3)}) 0%, rgba(0,0,0,${mid.toFixed(3)}) 46%, #000 100%)`,
          );
        }
        lightsCss = parts.join(",");
      }
      if (lightsCss !== lastLights) {
        lastLights = lightsCss;
        // Top to bottom: every light (intersect), then the beam.
        const layers = lightsCss ? `${lightsCss}, var(--hole)` : "var(--hole)";
        const composites = lightsCss ? lightsCss.split("radial-gradient").length - 1 : 0;
        dark.style.webkitMaskImage = layers;
        dark.style.maskImage = layers;
        dark.style.webkitMaskComposite = `${"source-in, ".repeat(composites)}source-over`;
        dark.style.maskComposite = `${"intersect, ".repeat(composites)}add`;
      }

      // Dust in the beam.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (beam <= 0.02) return;
      const calm = experience.get().reduceMotion;
      for (const m of motes) {
        if (!calm) {
          m.u += dt * 0.0035 * m.sp;
          m.v += dt * (0.002 * Math.sin(now * 0.0004 + m.ph) - 0.0018 * m.sp);
          if (m.u > 1.05) m.u -= 1.1;
          if (m.v < -0.05) m.v += 1.1;
          if (m.v > 1.05) m.v -= 1.1;
        }
        const px = m.u * w + (w / 2 - light.x) * 0.07 * m.z;
        const py = m.v * h + (h / 2 - light.y) * 0.07 * m.z;
        const d = Math.hypot(px - light.x, py - light.y) / radius;
        if (d >= 1) continue;
        const lit = (1 - d) * (1 - d) * beam * m.a * (0.6 + 0.4 * Math.sin(now * 0.002 * m.sp + m.ph));
        if (lit < 0.015) continue;
        ctx.globalAlpha = Math.min(1, lit);
        const r = m.r * (0.6 + m.z);
        ctx.drawImage(sprite, px - r, py - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    });

    return () => {
      off();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [active, varsRef]);

  return (
    <>
      <div ref={darkRef} className={`flashlight-darkness${masked ? "" : " is-fallback"}`} aria-hidden="true" />
      <div className="flashlight-bloom" aria-hidden="true" />
      <canvas ref={canvasRef} className="flashlight-dust" aria-hidden="true" />
    </>
  );
}
