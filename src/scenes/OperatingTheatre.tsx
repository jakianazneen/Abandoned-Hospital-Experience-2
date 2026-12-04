import { useEffect, useRef } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import { Glow, useLights } from "../components/Light";
import { useAudio } from "../components/HorrorAudioController";
import { useKeyed } from "../components/KeyedImage";
import { flashlight } from "../hooks/useFlashlight";
import { SCENES, figureImg, nurseImg } from "../data/scenes";
import { experience } from "../state/experience";
import type { SceneProps } from "../types/hospital";

const scene = SCENES[5];

/**
 * Scene 05 — the operating theatre.
 *
 * The lamp comes on by itself. Something moves behind the curtain. Footsteps
 * come closer. Then the room goes black, and when the light returns it is
 * standing in front of you. The sequence runs on a single timeline so the
 * picture, the sound and the camera shake land on the same frame.
 */
export default function OperatingTheatre({ active }: SceneProps) {
  const audio = useAudio();
  const lights = useLights([
    { x: 50, y: 43, r: 40, flicker: "surgical" },
    { x: 51.5, y: 18, r: 7 },
    { x: 12, y: 44, r: 17 },
  ]);
  const figure = useKeyed(figureImg, "emissive");
  const nurse = useKeyed(nurseImg, "silhouette");
  const shakeRef = useRef<HTMLDivElement>(null);
  const figRef = useRef<HTMLImageElement>(null);
  const lampGlowRef = useRef<HTMLDivElement>(null);
  const curtainShadowRef = useRef<HTMLImageElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const fig = figRef.current;
    const shakeEl = shakeRef.current;
    const shadow = curtainShadowRef.current;
    const lampGlow = lampGlowRef.current;
    if (!active || started.current || !fig || !shakeEl || !shadow || !lampGlow) return;
    started.current = true;

    const reduce = experience.get().reduceMotion;

    const shake = () => {
      if (reduce) return;
      const tl = gsap.timeline();
      for (let i = 0; i < 14; i++) {
        tl.to(shakeEl, {
          x: (Math.random() - 0.5) * 36,
          y: (Math.random() - 0.5) * 28,
          rotation: (Math.random() - 0.5) * 1.8,
          duration: 0.045,
          ease: "none",
        });
      }
      tl.to(shakeEl, { x: 0, y: 0, rotation: 0, duration: 0.3, ease: "power2.out" });
    };

    gsap
      .timeline()
      // 4.6s — the surgical light turns on by itself.
      .add(() => audio.play("clunk", { volume: 0.9 }), 4.6)
      .to(lights[1], { power: 1, duration: 0.06 }, 4.6)
      .to(lampGlow, { opacity: 1, duration: 0.1 }, 4.6)
      .to(lights[0], { power: 1, duration: 0.3, ease: "power2.out" }, 4.68)
      .to(lights[2], { power: 0.5, duration: 0.5, ease: "power2.out" }, 4.8)
      .add(() => audio.play("buzz", { volume: 0.16 }), 4.75)
      // 9.4s — a shadow moves behind the curtain.
      .add(() => audio.play("whisper", { volume: 0.4, pan: -0.7 }), 9.4)
      .fromTo(
        shadow,
        { xPercent: -40, opacity: 0 },
        { xPercent: 35, opacity: 0.8, duration: 3.4, ease: "sine.inOut", immediateRender: false },
        9.4,
      )
      .to(shadow, { opacity: 0, duration: 0.8 }, 12.8)
      // 10.6s — footsteps, closer and closer.
      .add(() => {
        const steps = audio.loop("footsteps", { volume: 0.08, fadeIn: 800, rate: 0.94 });
        audio.fadeTo(steps, 0.8, 7600);
      }, 10.6)
      // 18.4s — the room goes completely dark, and silent.
      .add(() => experience.set({ finale: true, record: null }), 18.4)
      .to(lights, { power: 0, duration: 0.04 }, 18.4)
      .to(lampGlow, { opacity: 0, duration: 0.04 }, 18.4)
      .add(() => flashlight.powerTo(0, 0.1), 18.4)
      .add(() => audio.stopAll(0.2), 18.5)
      // 20.4s — it is right there.
      .add(() => {
        audio.play("jumpscare", { volume: reduce ? 0.5 : 0.95 });
        flashlight.flicker(1.1, reduce ? 0.25 : 0.7);
        shake();
      }, 20.4)
      .to(fig, { opacity: 1, duration: reduce ? 0.6 : 0.04 }, 20.4)
      .to(lights[0], { power: 0.85, duration: 0.05 }, 20.4)
      .add(() => flashlight.powerTo(1, 0.05), 20.4)
      .fromTo(
        fig,
        { scale: 1 },
        { scale: 1.14, duration: 1.5, ease: "power1.out", immediateRender: false },
        20.4,
      )
      // 21.9s — cut to black.
      .set(fig, { opacity: 0 }, 21.9)
      .to(lights, { power: 0, duration: 0.04 }, 21.9)
      .add(() => flashlight.powerTo(0, 0.05), 21.9)
      .add(() => audio.stopAll(0.12), 21.9)
      .add(() => experience.set({ phase: "ended" }), 23.8);
  }, [active, figure, nurse, audio, lights]);

  return (
    <SceneStage
      scene={scene}
      active={active}
      lights={lights}
      shakeRef={shakeRef}
      glow={
        <div className="ot-lamp" ref={lampGlowRef}>
          <Glow x={51.5} y={18} r={6.5} color="rgba(226,240,255,.62)" />
          <Glow x={50} y={34} r={30} color="rgba(205,228,255,.07)" />
        </div>
      }
      overlay={
        figure ? (
          <img ref={figRef} className="final-figure" src={figure} alt="" draggable={false} />
        ) : null
      }
    >
      <div className="ot-curtain" style={{ left: "1%", top: "6%", width: "24%", height: "84%" }} aria-hidden="true">
        {nurse && (
          <img ref={curtainShadowRef} className="ot-curtain__shadow" src={nurse} alt="" draggable={false} />
        )}
      </div>

      <Hotspot
        x={68}
        y={56}
        w={16}
        h={35}
        label="Read the surgery log on the instrument tray"
        onClick={() => experience.set({ record: "surgery" })}
      />
      <Hotspot
        x={34}
        y={44}
        w={32}
        h={36}
        label="Look at the operating table"
        onClick={() => audio.play("rattle", { volume: 0.3, rate: 0.7 })}
      />
    </SceneStage>
  );
}
