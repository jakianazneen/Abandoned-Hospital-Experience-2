import gsap from "gsap";
import type { SceneId } from "../types/hospital";

type ProgressListener = (progress: number) => void;

const progressListeners = new Map<SceneId, Set<ProgressListener>>();

/** Scroll progress (0..1) of each scene's "hold" zone. */
export const progressBus = {
  emit(id: SceneId, progress: number) {
    progressListeners.get(id)?.forEach((listener) => listener(progress));
  },
  subscribe(id: SceneId, listener: ProgressListener) {
    let set = progressListeners.get(id);
    if (!set) {
      set = new Set();
      progressListeners.set(id, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  },
};

let blackoutEl: HTMLElement | null = null;

export const bindBlackout = (el: HTMLElement | null) => {
  blackoutEl = el;
};

export const setBlackout = (
  opacity: number,
  duration = 0,
  ease = "power2.inOut",
) => {
  if (!blackoutEl) return;
  gsap.to(blackoutEl, { opacity, duration, ease, overwrite: true });
};
