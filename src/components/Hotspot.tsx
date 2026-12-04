import type { RefObject } from "react";
import clsx from "clsx";
import { flashlight } from "../hooks/useFlashlight";

interface Props {
  /** Position and size in percent of the photograph. */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  onClick?: () => void;
  marker?: boolean;
  disabled?: boolean;
  className?: string;
  hotspotRef?: RefObject<HTMLButtonElement | null>;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * An invisible, keyboard-focusable button laid over an object in the
 * photograph. Its ring marker sits under the darkness layer, so interactable
 * objects are discovered with the flashlight. Focusing one brings the beam
 * (and, on narrow screens, the camera) to it.
 */
export default function Hotspot({
  x,
  y,
  w,
  h,
  label,
  onClick,
  marker = true,
  disabled = false,
  className,
  hotspotRef,
}: Props) {
  const focus = () => {
    const el = hotspotRef?.current;
    const plate = el?.closest<HTMLElement>(".scene-plate");
    if (!el || !plate) return;
    const pr = plate.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const vw = flashlight.viewW;
    const vh = flashlight.viewH;
    const cx = r.left - pr.left + r.width / 2;
    const cy = r.top - pr.top + r.height / 2;
    // The camera follows the beam, so aim at where the object will be once
    // the plate has panned as far towards it as it can.
    const panX = pr.width - vw;
    const panY = pr.height - vh;
    const nx = panX > 1 ? clamp01((cx - vw / 2) / panX) : 0;
    const ny = panY > 1 ? clamp01((cy - vh / 2) / panY) : 0;
    flashlight.moveTo(cx - panX * nx, cy - panY * ny);
  };

  return (
    <button
      ref={hotspotRef}
      type="button"
      className={clsx("hotspot", className)}
      style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
      aria-label={label}
      onClick={onClick}
      onFocus={focus}
      disabled={disabled}
    >
      {marker && <span className="hotspot-ring" aria-hidden="true" />}
    </button>
  );
}
