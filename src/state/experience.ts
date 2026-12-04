import { useSyncExternalStore } from "react";
import type { SceneId } from "../types/hospital";

export type Phase = "loading" | "gate" | "entrance" | "inside" | "ended";

export interface ExperienceState {
  phase: Phase;
  loadProgress: number;
  activeScene: SceneId;
  /** True once the entrance door has been opened. */
  entered: boolean;
  /** True once the final sequence has begun; scrolling is locked. */
  finale: boolean;
  muted: boolean;
  volume: number;
  reduceMotion: boolean;
  /** Id of the patient record currently open. */
  record: string | null;
  hint: string | null;
  /** One-shot event bookkeeping. */
  flags: Record<string, boolean>;
}

const systemReduce =
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let state: ExperienceState = {
  phase: "loading",
  loadProgress: 0,
  activeScene: "entrance",
  entered: false,
  finale: false,
  muted: false,
  volume: 0.8,
  reduceMotion: systemReduce,
  record: null,
  hint: null,
  flags: {},
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const experience = {
  get: () => state,
  set(patch: Partial<ExperienceState>) {
    state = { ...state, ...patch };
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  flag(id: string) {
    return !!state.flags[id];
  },
  setFlag(id: string, value = true) {
    if (!!state.flags[id] === value) return;
    state = { ...state, flags: { ...state.flags, [id]: value } };
    emit();
  },
};

/** Subscribe to a primitive slice of the experience state. */
export function useExperience<T>(selector: (state: ExperienceState) => T): T {
  return useSyncExternalStore(
    experience.subscribe,
    () => selector(experience.get()),
    () => selector(experience.get()),
  );
}
