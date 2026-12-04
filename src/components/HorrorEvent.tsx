import { useCallback, useEffect, useRef } from "react";
import { useAudio } from "./HorrorAudioController";
import { experience } from "../state/experience";
import { progressBus } from "../state/stage";
import type { HorrorEvent as HorrorEventConfig, SceneId } from "../types/hospital";

/**
 * Declarative horror event.
 *
 * - "enter": fires `delay` ms after the scene becomes active.
 * - "scroll": fires when the scene's scroll progress passes `at`.
 * - "click" / "flashlight": fires `delay` ms after the scene becomes active;
 *   the scene is expected to call the same sound from its handler.
 * One-shot events are remembered in the experience store, so they never
 * repeat when the visitor scrolls back.
 */
export function useHorrorEvent(event: HorrorEventConfig, active: boolean, onFire?: () => void) {
  const audio = useAudio();
  const latest = useRef(event);
  latest.current = event;
  const handler = useRef(onFire);
  handler.current = onFire;
  const fired = useRef(false);
  const { id, trigger, once, delay, at, scene } = event;

  const fire = useCallback(() => {
    const e = latest.current;
    if (once && (fired.current || experience.flag(id))) return;
    fired.current = true;
    if (once) experience.setFlag(id);
    if (e.sound) audio.play(e.sound, { volume: e.volume ?? 0.7, rate: e.rate, pan: e.pan });
    handler.current?.();
  }, [audio, id, once]);

  useEffect(() => {
    if (!active) return;
    if (once && experience.flag(id)) return;
    if (trigger === "scroll") {
      return progressBus.subscribe(scene, (progress) => {
        if (progress >= (at ?? 0.5)) fire();
      });
    }
    const timer = window.setTimeout(fire, delay ?? 0);
    return () => window.clearTimeout(timer);
  }, [active, at, delay, fire, id, once, scene, trigger]);
}

export default function HorrorEvent({
  event,
  active,
  onFire,
}: {
  event: HorrorEventConfig;
  active: boolean;
  onFire?: () => void;
}) {
  useHorrorEvent(event, active, onFire);
  return null;
}

/** Subscribes to the scroll progress (0..1) of a scene's hold zone. */
export function useSceneProgress(scene: SceneId, listener: (progress: number) => void) {
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => progressBus.subscribe(scene, (progress) => ref.current(progress)), [scene]);
}
