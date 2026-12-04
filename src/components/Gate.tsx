import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { horrorAudio } from "../audio/HorrorAudio";
import { experience, useExperience } from "../state/experience";

/**
 * Loading screen and content warning. The "Enter" click is the visitor's
 * first interaction, which is what unlocks audio in the browser.
 */
export default function Gate() {
  const phase = useExperience((state) => state.phase);
  const progress = useExperience((state) => state.loadProgress);
  const [reduce, setReduce] = useState(() => experience.get().reduceMotion);
  const rootRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = rootRef.current;
    if (phase !== "gate" || !el) return;
    gsap.fromTo(
      el.querySelectorAll("[data-rise]"),
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 1.3, stagger: 0.16, ease: "power2.out" },
    );
  }, [phase]);

  const enter = () => {
    if (started.current) return;
    started.current = true;
    experience.set({ reduceMotion: reduce });
    horrorAudio.unlock();
    const el = rootRef.current;
    if (!el) {
      experience.set({ phase: "entrance" });
      return;
    }
    gsap.to(el, {
      opacity: 0,
      duration: 1.5,
      ease: "power2.inOut",
      onComplete: () => experience.set({ phase: "entrance" }),
    });
  };

  if (phase === "loading") {
    return (
      <div className="gate gate--loading" role="status" aria-live="polite">
        <p className="gate__ward">Ward 13</p>
        <div className="gate__bar">
          <span style={{ transform: `scaleX(${Math.max(0.02, progress)})` }} />
        </div>
        <p className="gate__status">Unlocking the building — {Math.round(progress * 100)}%</p>
      </div>
    );
  }

  if (phase !== "gate") return null;

  return (
    <div className="gate" ref={rootRef}>
      <div className="gate__inner">
        <p className="gate__ward" data-rise>
          Ward 13 · Established 1897 · Closed forever
        </p>
        <h1 className="gate__title" data-rise>
          The Abandoned Hospital
        </h1>
        <p className="gate__note" data-rise>
          This experience contains darkness, flashing lights, sudden loud sounds and frightening
          images. Headphones are recommended.
        </p>
        <label className="gate__option" data-rise>
          <input
            type="checkbox"
            checked={reduce}
            onChange={(event) => setReduce(event.target.checked)}
          />
          <span>Reduce flashing lights and camera motion</span>
        </label>
        <button type="button" className="gate__enter" data-rise onClick={enter} autoFocus>
          Enter
        </button>
        <p className="gate__keys" data-rise>
          Move the pointer to aim the flashlight · Scroll to go deeper · W A S D also move the
          light
        </p>
      </div>
    </div>
  );
}
