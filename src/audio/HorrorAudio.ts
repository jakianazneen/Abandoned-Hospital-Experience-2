import { Howl, Howler } from "howler";
import { renderAllSounds } from "./synth";
import type { SoundId } from "../types/hospital";

export interface Voice {
  howl: Howl;
  id: number;
  volume: number;
}

export interface PlayOptions {
  volume?: number;
  rate?: number;
  pan?: number;
  fadeIn?: number;
}

/**
 * Thin, scene-friendly wrapper around Howler.js.
 *
 * Howler's `volume()` getter returns the *global* volume, so every playing
 * voice remembers its own level here in order to fade in and out correctly.
 */
export class HorrorAudio {
  private howls = new Map<SoundId, Howl>();
  private voices = new Set<Voice>();
  private ambient: Voice | null = null;
  private ambientId: SoundId | null = null;

  ready = false;
  muted = false;
  volume = 0.8;

  async prepare(onProgress?: (progress: number) => void): Promise<void> {
    const sounds = await renderAllSounds(onProgress);
    for (const [id, url] of sounds) {
      const pool = id === "heartbeat" || id === "beep" ? 6 : 3;
      this.howls.set(
        id,
        new Howl({
          src: [url],
          format: ["wav"],
          preload: true,
          pool,
          onloaderror: () => undefined,
        }),
      );
    }
    this.ready = true;
  }

  /** Must be called from a user gesture: resumes the AudioContext. */
  unlock() {
    Howler.volume(this.volume);
    Howler.mute(this.muted);
    const ctx = Howler.ctx as AudioContext | undefined;
    if (ctx && ctx.state === "suspended") void ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    Howler.mute(muted);
  }

  setVolume(volume: number) {
    this.volume = volume;
    Howler.volume(volume);
  }

  play(id: SoundId, options: PlayOptions = {}): Voice | null {
    const howl = this.howls.get(id);
    if (!howl || !this.ready) return null;
    const soundId = howl.play();
    const volume = options.volume ?? 1;
    howl.volume(volume, soundId);
    if (options.rate) howl.rate(options.rate, soundId);
    if (options.pan !== undefined) howl.stereo(options.pan, soundId);
    const voice: Voice = { howl, id: soundId, volume };
    this.voices.add(voice);
    howl.once(
      "end",
      () => {
        this.voices.delete(voice);
      },
      soundId,
    );
    return voice;
  }

  loop(id: SoundId, options: PlayOptions = {}): Voice | null {
    const howl = this.howls.get(id);
    if (!howl || !this.ready) return null;
    const soundId = howl.play();
    const volume = options.volume ?? 1;
    howl.loop(true, soundId);
    if (options.fadeIn) {
      howl.volume(0, soundId);
      howl.fade(0, volume, options.fadeIn, soundId);
    } else {
      howl.volume(volume, soundId);
    }
    if (options.rate) howl.rate(options.rate, soundId);
    if (options.pan !== undefined) howl.stereo(options.pan, soundId);
    const voice: Voice = { howl, id: soundId, volume };
    this.voices.add(voice);
    return voice;
  }

  fadeTo(voice: Voice | null, volume: number, ms: number) {
    if (!voice) return;
    voice.howl.fade(voice.volume, volume, ms, voice.id);
    voice.volume = volume;
  }

  stop(voice: Voice | null, fadeMs = 0) {
    if (!voice) return;
    this.voices.delete(voice);
    if (fadeMs > 0) {
      voice.howl.fade(voice.volume, 0, fadeMs, voice.id);
      voice.howl.once(
        "fade",
        () => {
          voice.howl.stop(voice.id);
        },
        voice.id,
      );
    } else {
      voice.howl.stop(voice.id);
    }
  }

  stopAll(fadeMs = 0) {
    for (const voice of [...this.voices]) this.stop(voice, fadeMs);
    this.ambient = null;
    this.ambientId = null;
  }

  /** Crossfades to the looping bed of the current scene. */
  setAmbience(id: SoundId, volume: number, fadeMs = 2500) {
    if (!this.ready || this.ambientId === id) return;
    if (this.ambient) this.stop(this.ambient, fadeMs);
    this.ambientId = id;
    this.ambient = this.loop(id, { volume, fadeIn: fadeMs });
  }
}

export const horrorAudio = new HorrorAudio();
