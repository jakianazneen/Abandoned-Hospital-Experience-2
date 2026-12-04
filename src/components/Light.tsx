import { useState } from "react";
import clsx from "clsx";
import type { FlickerKind, PracticalLight } from "../hooks/useFlashlight";

export interface LightDef {
  x: number;
  y: number;
  r: number;
  flicker?: FlickerKind;
}

/**
 * Stable light objects for a scene. They start dark; scenes switch them on
 * with GSAP (`gsap.to(lights[0], { power: 1 })`) and the Flashlight cuts a
 * matching hole in the darkness every frame.
 */
export function useLights(defs: LightDef[]): PracticalLight[] {
  const [lights] = useState<PracticalLight[]>(() => defs.map((def) => ({ ...def, power: 0 })));
  return lights;
}

/** Soft coloured bloom around a light source (the light itself is a mask hole). */
export function Glow({
  x,
  y,
  r,
  color,
  className,
}: {
  x: number;
  y: number;
  r: number;
  color: string;
  className?: string;
}) {
  const size = `calc(var(--pw) * ${r / 100})`;
  return (
    <div
      className={clsx("glow", className)}
      aria-hidden="true"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        width: size,
        height: size,
        margin: `calc(var(--pw) * ${-r / 200}) 0 0 calc(var(--pw) * ${-r / 200})`,
        background: `radial-gradient(circle closest-side, ${color} 0%, transparent 100%)`,
      }}
    />
  );
}
