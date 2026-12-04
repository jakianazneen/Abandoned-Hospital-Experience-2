import { useEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { experience } from "../state/experience";

export type FlickerKind = "none" | "lamp" | "tube" | "surgical";

/** A light source that exists inside the scene (lamp, tube, monitor glow). */
export interface PracticalLight {
  /** Position in image space, percent of the plate. */
  x: number;
  y: number;
  /** Radius in percent of the plate width. */
  r: number;
  /** 0 = dark, 1 = fully revealed. */
  power: number;
  flicker?: FlickerKind;
}

export type FrameListener = (
  flashlight: FlashlightController,
  time: number,
  dt: number,
) => void;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const vnoise = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};

/**
 * Single source of truth for the visitor's flashlight. Scenes never re-render
 * when it moves: they read it inside one shared requestAnimationFrame loop.
 */
export class FlashlightController {
  x = 0;
  y = 0;
  tx = 0;
  ty = 0;
  radius = 320;
  /** Brightness of the beam, 0 (dead) .. 1. */
  beam = 1;
  viewW = 1;
  viewH = 1;
  /** Current plate geometry, written by the active SceneStage every frame. */
  plateX = 0;
  plateY = 0;
  plateW = 1;
  plateH = 1;

  private listeners = new Set<FrameListener>();
  private raf = 0;
  private last = 0;
  private touched = false;
  private flickerUntil = 0;
  private flickerDepth = 0;

  resize(w: number, h: number) {
    this.viewW = w;
    this.viewH = h;
    this.radius = clamp(Math.min(w, h) * 0.36, 150, 400);
    if (!this.touched) {
      this.x = this.tx = w / 2;
      this.y = this.ty = h * 0.52;
    } else {
      this.tx = clamp(this.tx, 0, w);
      this.ty = clamp(this.ty, 0, h);
    }
  }

  moveTo(x: number, y: number, immediate = false) {
    this.touched = true;
    this.tx = clamp(x, 0, this.viewW);
    this.ty = clamp(y, 0, this.viewH);
    if (immediate) {
      this.x = this.tx;
      this.y = this.ty;
    }
  }

  nudge(dx: number, dy: number) {
    this.moveTo(this.tx + dx * this.viewW, this.ty + dy * this.viewH);
  }

  /** Scripted stutter of the beam (lights failing, scares). */
  flicker(seconds: number, depth = 0.6) {
    this.flickerUntil = performance.now() + seconds * 1000;
    this.flickerDepth = depth;
  }

  powerTo(beam: number, duration: number, ease = "power2.inOut") {
    gsap.killTweensOf(this, "beam");
    gsap.to(this, { beam, duration, ease });
  }

  /** Effective beam brightness including flicker, 0..1. */
  beamLevel(now: number) {
    let beam = this.beam;
    const calm = experience.get().reduceMotion;
    if (now < this.flickerUntil) {
      beam *= 1 - this.flickerDepth * (hash(Math.floor(now / 45)) > 0.45 ? 1 : 0.15);
    } else if (!calm) {
      beam *= 0.965 + 0.035 * vnoise(now * 0.011);
    }
    return clamp(beam, 0, 1);
  }

  onFrame(listener: FrameListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const k = 1 - Math.exp(-dt * 13);
      this.x += (this.tx - this.x) * k;
      this.y += (this.ty - this.y) * k;
      this.listeners.forEach((listener) => listener(this, now, dt));
    };
    this.raf = requestAnimationFrame(tick);
  }
}

export const flashlight = new FlashlightController();

export function useFlashlight() {
  return flashlight;
}

/**
 * Fires `onLit` once the beam has rested on the element for `hold` seconds.
 * This is the "flashlight" event trigger.
 */
export function useIlluminated(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onLit: () => void,
  hold = 0.7,
) {
  const callback = useRef(onLit);
  callback.current = onLit;

  useEffect(() => {
    if (!active) return;
    let accumulated = 0;
    let fired = false;
    return flashlight.onFrame((light, _time, dt) => {
      if (fired) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = light.radius * 0.12;
      const inside =
        light.x > rect.left - pad &&
        light.x < rect.right + pad &&
        light.y > rect.top - pad &&
        light.y < rect.bottom + pad;
      accumulated = inside ? accumulated + dt : Math.max(0, accumulated - dt * 2);
      if (accumulated >= hold) {
        fired = true;
        callback.current();
      }
    });
  }, [ref, active, hold]);
}
