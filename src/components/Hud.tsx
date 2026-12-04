import { useEffect, useRef } from "react";
import gsap from "gsap";
import clsx from "clsx";
import { SCENES, sceneById } from "../data/scenes";
import { useExperience } from "../state/experience";
import { SoundControls } from "./HorrorAudioController";

/** Film-slate text in the letterbox bars: where you are and how to go on. */
export default function Hud() {
  const phase = useExperience((state) => state.phase);
  const activeScene = useExperience((state) => state.activeScene);
  const hint = useExperience((state) => state.hint);
  const captionRef = useRef<HTMLDivElement>(null);
  const scene = sceneById(activeScene);

  useEffect(() => {
    const el = captionRef.current;
    if (phase !== "inside" || !el) return;
    const tl = gsap.timeline();
    tl.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.8, ease: "power2.out" }).to(
      el,
      { opacity: 0, duration: 1.6, ease: "power1.in" },
      "+=4.6",
    );
    return () => {
      tl.kill();
    };
  }, [activeScene, phase]);

  if (phase !== "entrance" && phase !== "inside") return null;

  return (
    <div className="hud">
      <header className="hud__bar hud__bar--top">
        <div className="hud__brand">
          <span className="hud__ward">Ward 13</span>
          <span className="hud__meta">Est. 1897 · Closed forever</span>
        </div>
        <SoundControls />
      </header>

      <div className="hud__caption" ref={captionRef} aria-hidden="true">
        <span className="hud__caption-loc">{scene.location}</span>
        <span className="hud__caption-title">{scene.title}</span>
      </div>

      <footer className="hud__bar hud__bar--bottom">
        <div className="hud__slate">
          <span className="hud__index">{String(scene.index + 1).padStart(2, "0")} / 06</span>
          <span className="hud__name">{scene.title}</span>
        </div>
        <p className={clsx("hud__hint", hint && "is-visible")} role="status">
          {hint}
        </p>
        <div className="hud__depth" aria-hidden="true">
          {SCENES.map((item) => (
            <span
              key={item.id}
              className={clsx(
                "hud__tick",
                item.id === activeScene && "is-active",
                item.index < scene.index && "is-past",
              )}
            />
          ))}
        </div>
      </footer>

      <p className="sr-only" aria-live="polite">
        {`Scene ${scene.index + 1} of 6: ${scene.title}. ${scene.description}`}
      </p>
    </div>
  );
}
