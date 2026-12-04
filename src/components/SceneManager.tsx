import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import clsx from "clsx";
import { SCENES, sceneById } from "../data/scenes";
import { horrorAudio } from "../audio/HorrorAudio";
import { experience, useExperience } from "../state/experience";
import { bindBlackout, progressBus, setBlackout } from "../state/stage";
import HospitalEntrance from "../scenes/HospitalEntrance";
import PatientWard from "../scenes/PatientWard";
import ECGRoom from "../scenes/ECGRoom";
import NurseCorridor from "../scenes/NurseCorridor";
import IsolationRoom from "../scenes/IsolationRoom";
import OperatingTheatre from "../scenes/OperatingTheatre";
import type { HospitalScene } from "../types/hospital";

gsap.registerPlugin(ScrollTrigger);

function renderScene(scene: HospitalScene, active: boolean) {
  switch (scene.id) {
    case "entrance":
      return <HospitalEntrance active={active} />;
    case "patient-ward":
      return <PatientWard active={active} />;
    case "ecg-room":
      return <ECGRoom active={active} />;
    case "nurse-corridor":
      return <NurseCorridor active={active} />;
    case "isolation-room":
      return <IsolationRoom active={active} />;
    case "operating-theatre":
      return <OperatingTheatre active={active} />;
  }
}

/**
 * One continuous experience.
 *
 * The page is a tall, empty scroll track; the hospital itself is a fixed
 * stage. Each section owns a transition zone (the previous room fades out,
 * this one fades in, like walking through a doorway) and a hold zone in which
 * the camera slowly pushes in and scroll-triggered events fire.
 */
export default function SceneManager() {
  const phase = useExperience((state) => state.phase);
  const entered = useExperience((state) => state.entered);
  const finale = useExperience((state) => state.finale);
  const activeScene = useExperience((state) => state.activeScene);
  const blackoutRef = useRef<HTMLDivElement>(null);
  const layers = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    bindBlackout(blackoutRef.current);
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    return () => bindBlackout(null);
  }, []);

  // No scrolling until the door has been opened, or once the finale begins.
  useEffect(() => {
    const locked =
      phase === "loading" || phase === "gate" || phase === "entrance" || phase === "ended" || finale;
    document.documentElement.classList.toggle("is-locked", locked);
  }, [phase, finale]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const sections = gsap.utils.toArray<HTMLElement>(".scroll-section");
      sections.forEach((section, i) => {
        const scene = SCENES[i];
        const layer = layers.current[i];

        ScrollTrigger.create({
          trigger: section,
          start: "top center",
          end: "bottom center",
          onEnter: () => experience.set({ activeScene: scene.id }),
          onEnterBack: () => experience.set({ activeScene: scene.id }),
        });
        if (i === 0 || !layer) return;

        const previous = layers.current[i - 1];
        const hold = Math.max(0.5, section.offsetHeight / window.innerHeight - 1);
        const from = i === 1 ? 1 : 1.06;
        const timeline = gsap.timeline({
          scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: 0.5 },
        });
        if (previous) {
          timeline.fromTo(
            previous,
            { autoAlpha: 1, scale: from },
            { autoAlpha: 0, scale: from + 0.14, duration: 0.42, ease: "power1.in", immediateRender: false },
            0,
          );
        }
        timeline
          .fromTo(
            layer,
            { autoAlpha: 0, scale: 1.1 },
            { autoAlpha: 1, scale: 1, duration: 0.52, ease: "power1.out" },
            0.48,
          )
          .to(layer, { scale: 1.06, duration: hold, ease: "none" }, 1);

        ScrollTrigger.create({
          trigger: section,
          start: "top top",
          end: "bottom top",
          onUpdate: (self) => progressBus.emit(scene.id, self.progress),
        });
      });
    });
    return () => ctx.revert();
  }, []);

  // The door has opened: step through it into the first ward.
  useEffect(() => {
    if (!entered) return;
    const section = document.getElementById("patient-ward");
    if (!section) return;
    // Land just past the doorway transition, so the ward is fully revealed
    // underneath the black veil that the door sequence left behind.
    window.scrollTo(0, section.offsetTop + window.innerHeight * 1.02);
    experience.set({ phase: "inside", activeScene: "patient-ward" });
    const timer = window.setTimeout(() => setBlackout(0, 2.6), 950);
    return () => window.clearTimeout(timer);
  }, [entered]);

  useEffect(() => {
    if (phase === "entrance") {
      experience.set({ hint: "Click the door to enter" });
      return;
    }
    if (phase !== "inside") return;
    experience.set({
      hint: experience.get().reduceMotion ? "Scroll down to go deeper" : "Scroll to go deeper",
    });
    const timer = window.setTimeout(() => experience.set({ hint: null }), 7000);
    return () => window.clearTimeout(timer);
  }, [activeScene, phase]);

  // Each room has its own bed of sound.
  useEffect(() => {
    if (phase !== "entrance" && phase !== "inside") return;
    const scene = sceneById(activeScene);
    horrorAudio.setAmbience(scene.ambientSound, scene.id === "entrance" ? 0.55 : 0.42, 2500);
  }, [activeScene, phase]);

  return (
    <>
      <main className="scroll-track">
        {SCENES.map((scene) => (
          <section
            key={scene.id}
            id={scene.id}
            className={clsx(
              "scroll-section",
              scene.id === "entrance" && "scroll-section--entrance",
              scene.id === "operating-theatre" && "scroll-section--last",
            )}
            aria-label={scene.title}
          >
            <h2 className="sr-only">{scene.title}</h2>
            <p className="sr-only">{scene.description}</p>
          </section>
        ))}
      </main>

      <div className="stage">
        {SCENES.map((scene, i) => (
          <div
            key={scene.id}
            className="scene-layer"
            ref={(el) => {
              layers.current[i] = el;
            }}
            inert={activeScene !== scene.id}
          >
            {renderScene(scene, activeScene === scene.id)}
          </div>
        ))}
      </div>

      <div className="blackout" ref={blackoutRef} aria-hidden="true" />
    </>
  );
}
