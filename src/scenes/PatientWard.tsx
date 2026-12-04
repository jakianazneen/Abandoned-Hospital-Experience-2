import { useEffect, useRef } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import HorrorEvent, { useSceneProgress } from "../components/HorrorEvent";
import { useAudio } from "../components/HorrorAudioController";
import { useKeyed } from "../components/KeyedImage";
import { SCENES, nurseImg, wheelchairImg } from "../data/scenes";
import { experience } from "../state/experience";
import type { HorrorEvent as HorrorEventConfig, SceneProps } from "../types/hospital";

const scene = SCENES[1];

/** The moonlit privacy curtain on the right, in percent of the photograph. */
const CURTAIN = { x: 68.6, y: 3.9, w: 13.6, h: 50.5 };

const EVENTS: Record<string, HorrorEventConfig> = {
  knock: {
    id: "ward.knock",
    scene: "patient-ward",
    trigger: "enter",
    sound: "knock",
    once: true,
    delay: 6500,
    volume: 0.34,
    rate: 0.82,
    pan: 0.55,
  },
  whisper: {
    id: "ward.whisper",
    scene: "patient-ward",
    trigger: "enter",
    sound: "whisper",
    once: true,
    delay: 15000,
    volume: 0.3,
    pan: -0.6,
  },
};

/**
 * Scene 01 — the empty ward.
 *
 * Nothing here is animated artwork: the curtain that stirs, the shadow behind
 * it and the wheelchair that rolls forward are cut out of the photograph and
 * the keyed sprites, so the room stays photographic.
 */
export default function PatientWard({ active }: SceneProps) {
  const audio = useAudio();
  const curtainRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLImageElement>(null);
  const chairRef = useRef<HTMLDivElement>(null);
  const figure = useKeyed(nurseImg, "silhouette");
  const chair = useKeyed(wheelchairImg, "cutout");

  const rollChair = () => {
    const el = chairRef.current;
    if (experience.flag("ward.chair") || !el) return;
    experience.setFlag("ward.chair");
    gsap.to(el, { xPercent: -24, duration: 7, ease: "sine.inOut" });
    audio.play("roll", { volume: 0.5, pan: 0.3 });
  };

  useSceneProgress("patient-ward", (progress) => {
    if (progress > 0.4) rollChair();
  });

  useEffect(() => {
    const curtain = curtainRef.current;
    const shadow = shadowRef.current;
    if (!active || !curtain || !shadow) return;

    // The curtain stirs every so often, with no wind in the room.
    const sway = gsap.timeline({ repeat: -1, repeatDelay: 9, paused: true });
    sway
      .to(curtain, { skewX: 1.7, scaleY: 1.018, duration: 1.7, ease: "sine.inOut" })
      .to(curtain, { skewX: -1.1, scaleY: 1.008, duration: 2.1, ease: "sine.inOut" })
      .to(curtain, { skewX: 0, scaleY: 1, duration: 1.8, ease: "sine.inOut" });

    const calls = [
      gsap.delayedCall(7.5, () => {
        sway.play();
        audio.play("paper", { volume: 0.2, rate: 0.55, pan: 0.5 });
      }),
      gsap.delayedCall(17, () => {
        if (experience.flag("ward.shadow")) return;
        experience.setFlag("ward.shadow");
        audio.play("sting", { volume: 0.22, pan: 0.4 });
        gsap
          .timeline()
          .to(shadow, { opacity: 0.8, duration: 1.3, ease: "power1.inOut" })
          .to(shadow, { opacity: 0, duration: 1.7, ease: "power1.in" }, "+=1.3");
      }),
      gsap.delayedCall(23, rollChair),
    ];

    return () => {
      sway.kill();
      calls.forEach((call) => call.kill());
      gsap.killTweensOf(curtain);
      gsap.killTweensOf(shadow);
      gsap.set(curtain, { skewX: 0, scaleY: 1 });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, figure]);

  const cabinet = () => {
    audio.play("rattle", { volume: 0.3, rate: 0.8, pan: -0.6 });
    if (experience.flag("ward.cabinet")) return;
    experience.setFlag("ward.cabinet");
    gsap.delayedCall(0.9, () => audio.play("whisper", { volume: 0.22, pan: -0.7 }));
  };

  return (
    <SceneStage scene={scene} active={active}>
      <HorrorEvent event={EVENTS.knock} active={active} />
      <HorrorEvent event={EVENTS.whisper} active={active} />

      <div
        className="curtain-clone"
        ref={curtainRef}
        style={{
          left: `${CURTAIN.x}%`,
          top: `${CURTAIN.y}%`,
          width: `${CURTAIN.w}%`,
          height: `${CURTAIN.h}%`,
          backgroundImage: `url(${scene.background})`,
          backgroundPosition: `calc(var(--pw) * ${-CURTAIN.x / 100}) calc(var(--ph) * ${-CURTAIN.y / 100})`,
        }}
      >
        {figure && (
          <img
            ref={shadowRef}
            className="curtain-shadow"
            src={figure}
            alt=""
            style={{ left: "6%", top: "4%", height: "96%" }}
            draggable={false}
          />
        )}
      </div>

      <div className="ward-chair" ref={chairRef}>
        <span className="ward-chair__shadow" aria-hidden="true" />
        {chair && <img src={chair} alt="An empty wheelchair" draggable={false} />}
      </div>

      <Hotspot
        x={4}
        y={62}
        w={30}
        h={34}
        label="Read the chart at the foot of the bed"
        onClick={() => experience.set({ record: "admission" })}
      />
      <Hotspot x={6.5} y={17} w={20} h={51} label="Open the medicine cabinet" onClick={cabinet} />
    </SceneStage>
  );
}
