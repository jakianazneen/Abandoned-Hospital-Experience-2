export type SceneId =
  | "entrance"
  | "patient-ward"
  | "ecg-room"
  | "nurse-corridor"
  | "isolation-room"
  | "operating-theatre";

export type SoundId =
  | "wind"
  | "ambience"
  | "buzz"
  | "drone"
  | "doorCreak"
  | "footsteps"
  | "heartbeat"
  | "beep"
  | "flatline"
  | "whisper"
  | "scratch"
  | "knock"
  | "pound"
  | "impact"
  | "jumpscare"
  | "sting"
  | "rattle"
  | "paper"
  | "clunk"
  | "hiss"
  | "roll";

export interface HospitalScene {
  id: SceneId;
  index: number;
  title: string;
  /** Short location caption shown like a film slate. */
  location: string;
  background: string;
  ambientSound: SoundId;
  description: string;
}

export type EventTrigger = "scroll" | "click" | "flashlight" | "enter";

export interface HorrorEvent {
  id: string;
  scene: SceneId;
  trigger: EventTrigger;
  sound?: SoundId;
  once: boolean;
  /** Delay in milliseconds for "enter" events. */
  delay?: number;
  /** Scroll progress (0..1) inside the scene for "scroll" events. */
  at?: number;
  volume?: number;
  rate?: number;
  pan?: number;
}

export interface RecordLine {
  k?: string;
  v: string;
  hand?: boolean;
}

export interface PatientRecord {
  id: string;
  heading: string;
  sub: string;
  ref: string;
  date: string;
  lines: RecordLine[];
  stamp: string;
}

export interface SceneProps {
  active: boolean;
}
