import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import Flashlight from "./Flashlight";
import { flashlight, type PracticalLight } from "../hooks/useFlashlight";
import { experience } from "../state/experience";
import type { HospitalScene } from "../types/hospital";

interface Props {
  scene: HospitalScene;
  active: boolean;
  lights?: PracticalLight[];
  /** Scene content in image space; lit only by the flashlight. */
  children?: ReactNode;
  /** Emissive content in image space; drawn above the darkness. */
  glow?: ReactNode;
  /** Content in viewport space, above everything (titles, the final figure). */
  overlay?: ReactNode;
  zoomRef?: RefObject<HTMLDivElement | null>;
  shakeRef?: RefObject<HTMLDivElement | null>;
}

/** All environment plates are 1280×720. */
const ASPECT = 16 / 9;
/** Headroom so the camera can pan and sway without exposing an edge. */
const ZOOM = 1.07;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * A 2.5D room.
 *
 * The photograph is laid out as a plate that always covers the viewport. The
 * plate is slightly larger than the screen and follows the visitor's gaze, so
 * looking around feels like turning a camera rather than moving a cursor.
 * Everything inside is positioned in percentages of the photograph, which
 * keeps hotspots glued to the objects they belong to at any screen size.
 */
export default function SceneStage({
  scene,
  active,
  lights,
  children,
  glow,
  overlay,
  zoomRef,
  shakeRef,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const ownZoom = useRef<HTMLDivElement>(null);
  const zoom = zoomRef ?? ownZoom;
  const plateRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const size = useRef({ w: 1, h: 1, iw: 1, ih: 1 });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const plate = plateRef.current;
    const glowEl = glowRef.current;
    if (!stage || !plate || !glowEl) return;

    const measure = () => {
      const w = stage.clientWidth || window.innerWidth;
      const h = stage.clientHeight || window.innerHeight;
      const ih = Math.max(h, w / ASPECT) * ZOOM;
      const iw = ih * ASPECT;
      size.current = { w, h, iw, ih };
      for (const el of [plate, glowEl]) {
        el.style.width = `${iw}px`;
        el.style.height = `${ih}px`;
        el.style.setProperty("--pw", `${iw}px`);
        el.style.setProperty("--ph", `${ih}px`);
      }
      flashlight.resize(w, h);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    const plate = plateRef.current;
    const glowEl = glowRef.current;
    if (!plate || !glowEl) return;

    return flashlight.onFrame((light, time) => {
      const { w, h, iw, ih } = size.current;
      let x = -(iw - w) * clamp01(light.tx / w);
      let y = -(ih - h) * clamp01(light.ty / h);
      if (!experience.get().reduceMotion) {
        // Hand-held breathing.
        x += Math.sin(time * 0.00043) * 3.2 + Math.sin(time * 0.0011) * 1.2;
        y += Math.cos(time * 0.00037) * 2.4 + Math.sin(time * 0.0009) * 1;
      }
      light.plateX = x;
      light.plateY = y;
      light.plateW = iw;
      light.plateH = ih;
      const transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      plate.style.transform = transform;
      glowEl.style.transform = transform;
    });
  }, [active]);

  return (
    <div className="scene-stage" ref={stageRef}>
      <div className="scene-shake" ref={shakeRef}>
        <div className="scene-zoom" ref={zoom}>
          <div className="scene-plate" ref={plateRef}>
            <div className="scene-plate-inner">
              <img
                className="scene-bg"
                src={scene.background}
                alt={scene.description}
                draggable={false}
              />
              {children}
            </div>
          </div>
          <Flashlight active={active} lights={lights} varsRef={zoom} />
          <div className="scene-plate scene-plate--glow" ref={glowRef}>
            <div className="scene-plate-inner">{glow}</div>
          </div>
          {overlay && <div className="scene-overlay">{overlay}</div>}
        </div>
      </div>
    </div>
  );
}
