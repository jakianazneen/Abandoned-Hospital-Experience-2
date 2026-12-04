import { createContext, useContext, useEffect, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { horrorAudio } from "../audio/HorrorAudio";
import { experience, useExperience } from "../state/experience";

const AudioContext = createContext(horrorAudio);

/** Access the Howler-backed sound controller from any scene. */
export const useAudio = () => useContext(AudioContext);

/**
 * Provides the sound controller and keeps Howler's global mute/volume in sync
 * with the experience store. Audio only starts after the visitor's first
 * click (see Gate), so autoplay restrictions are never triggered.
 */
export function HorrorAudioProvider({ children }: { children: ReactNode }) {
  const muted = useExperience((state) => state.muted);
  const volume = useExperience((state) => state.volume);

  useEffect(() => {
    horrorAudio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    horrorAudio.setVolume(volume);
  }, [volume]);

  return <AudioContext.Provider value={horrorAudio}>{children}</AudioContext.Provider>;
}

/** Mute / unmute and volume, in the top bar. */
export function SoundControls() {
  const muted = useExperience((state) => state.muted);
  const volume = useExperience((state) => state.volume);

  return (
    <div className="sound">
      <button
        type="button"
        className="sound__btn"
        aria-pressed={muted}
        aria-label={muted ? "Unmute sound" : "Mute sound"}
        onClick={() => experience.set({ muted: !muted })}
      >
        {muted ? <VolumeX size={17} strokeWidth={1.4} /> : <Volume2 size={17} strokeWidth={1.4} />}
      </button>
      <input
        type="range"
        className="sound__range"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        aria-label="Volume"
        onChange={(event) =>
          experience.set({ volume: Number(event.target.value), muted: false })
        }
      />
    </div>
  );
}

export default HorrorAudioProvider;
