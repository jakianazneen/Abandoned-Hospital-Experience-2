import { useEffect, useRef } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import HorrorEvent from "../components/HorrorEvent";
import { useAudio } from "../components/HorrorAudioController";
import { useKeyed } from "../components/KeyedImage";
import { useIlluminated } from "../hooks/useFlashlight";
import { SCENES, nurseImg } from "../data/scenes";
import { experience, useExperience } from "../state/experience";
import type { HorrorEvent as HorrorEventConfig, SceneProps } from "../types/hospital";

const scene = SCENES[4];

/** The wire-glass observation window and the door, in percent of the photograph. */
const WINDOW = { x: 37.4, y: 18.9, w: 7.5, h: 14.3 };
const DOOR = { x: 31.6, y: 4.6, w: 19, h: 70.5 };

const EVENTS: HorrorEventConfig[] = [
  {
    id: "iso.knock",
    scene: "isolation-room",
    trigger: "enter",
    sound: "knock",
    once: true,
    delay: 4500,
    volume: 0.75,
  },
  {
    id: "iso.pound",
    scene: "isolation-room",
    trigger: "enter",
    sound: "pound",
    once: true,
    delay: 17500,
    volume: 0.5,
  },
];

/**
 * Scene 04 — the isolation room.
 *
 * Knocking on the door, scratching inside the wall, a shadow crossing the
 * observation window. The handle does not give at first. It does on the
 * third try, and what was hidden behind the lock plate falls out.
 */
export default function IsolationRoom({ active }: SceneProps) {
  const audio = useAudio();
  const figure = useKeyed(nurseImg, "silhouette");
  const doorRef = useRef<HTMLDivElement>(null);
  const windowLightRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLImageElement>(null);
  const plateRef = useRef<HTMLSpanElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const wallRef = useRef<HTMLButtonElement>(null);
  const clicks = useRef(0);
  const record = useExperience((state) => state.record);
  const previousRecord = useRef<string | null>(null);

  const shake = (strength: number) => {
    const door = doorRef.current;
    if (!door) return;
    gsap
      .timeline()
      .to(door, { x: 5 * strength, duration: 0.04 })
      .to(door, { x: -4 * strength, duration: 0.05 })
      .to(door, { x: 3 * strength, duration: 0.05 })
      .to(door, { x: 0, duration: 0.09 });
  };

  const scratching = () => {
    if (experience.flag("iso.scratch")) return;
    experience.setFlag("iso.scratch");
    audio.play("scratch", { volume: 0.55, pan: -0.5 });
    gsap.delayedCall(2.6, () => audio.play("whisper", { volume: 0.3, pan: -0.4 }));
  };

  useIlluminated(wallRef, active, scratching, 1.3);

  const handle = () => {
    if (experience.flag("iso.opened")) return;
    clicks.current += 1;
    const n = clicks.current;
    audio.play("rattle", { volume: 0.45 + n * 0.12 });
    shake(1 + n * 0.5);
    if (n === 2) gsap.delayedCall(0.8, () => audio.play("pound", { volume: 0.6 }));
    if (n < 3) return;

    experience.setFlag("iso.opened");
    audio.play("clunk", { volume: 0.7 });
    gsap
      .timeline()
      .set(plateRef.current, { opacity: 1, yPercent: 0, rotation: 0 })
      .to(plateRef.current, { yPercent: 850, rotation: 75, duration: 0.9, ease: "power2.in" }, 0.05)
      .set(noteRef.current, { opacity: 1, yPercent: 0, xPercent: 0, rotation: 0 }, 0.2)
      .to(
        noteRef.current,
        { yPercent: 1150, xPercent: -180, rotation: -55, duration: 1.5, ease: "power1.in" },
        0.25,
      )
      .add(() => experience.set({ record: "patient13" }), 1.8);
  };

  // A shadow crosses the observation window.
  useEffect(() => {
    const shadow = shadowRef.current;
    const light = windowLightRef.current;
    if (!active || !shadow || !light) return;
    const call = gsap.delayedCall(10.5, () => {
      if (experience.flag("iso.shadow")) return;
      experience.setFlag("iso.shadow");
      gsap
        .timeline()
        .to(light, { opacity: 1, duration: 0.6 })
        .fromTo(
          shadow,
          { xPercent: -75, opacity: 0.9 },
          { xPercent: 17, duration: 2.9, ease: "none" },
          0.2,
        )
        .to(light, { opacity: 0.15, duration: 1.6 }, 3.1);
    });
    return () => {
      call.kill();
    };
  }, [active, figure]);

  // After the file has been read, she is standing at the window.
  useEffect(() => {
    const was = previousRecord.current;
    previousRecord.current = record;
    const shadow = shadowRef.current;
    const light = windowLightRef.current;
    if (was !== "patient13" || record !== null || !active || !shadow || !light) return;
    audio.play("sting", { volume: 0.5 });
    audio.play("pound", { volume: 0.7 });
    gsap
      .timeline()
      .to(light, { opacity: 1, duration: 0.5 })
      .set(shadow, { xPercent: -29, opacity: 0 }, 0)
      .to(shadow, { opacity: 0.92, duration: 0.6 }, 0.2)
      .to(light, { opacity: 0.15, duration: 0.25 }, 4.2)
      .to(shadow, { opacity: 0, duration: 0.2 }, 4.2);
  }, [record, active, audio]);

  return (
    <SceneStage
      scene={scene}
      active={active}
      glow={
        <>
          <div
            className="iso-window-light"
            ref={windowLightRef}
            style={{
              left: `${WINDOW.x}%`,
              top: `${WINDOW.y}%`,
              width: `${WINDOW.w}%`,
              height: `${WINDOW.h}%`,
            }}
            aria-hidden="true"
          />
          <div
            className="iso-window"
            style={{
              left: `${WINDOW.x}%`,
              top: `${WINDOW.y}%`,
              width: `${WINDOW.w}%`,
              height: `${WINDOW.h}%`,
            }}
            aria-hidden="true"
          >
            {figure && <img ref={shadowRef} className="iso-shadow" src={figure} alt="" draggable={false} />}
          </div>
        </>
      }
    >
      {EVENTS.map((event) => (
        <HorrorEvent key={event.id} event={event} active={active} />
      ))}

      <div
        className="iso-door"
        ref={doorRef}
        style={{
          left: `${DOOR.x}%`,
          top: `${DOOR.y}%`,
          width: `${DOOR.w}%`,
          height: `${DOOR.h}%`,
          backgroundImage: `url(${scene.background})`,
          backgroundPosition: `calc(var(--pw) * ${-DOOR.x / 100}) calc(var(--ph) * ${-DOOR.y / 100})`,
        }}
        aria-hidden="true"
      />
      <span
        className="iso-plate"
        ref={plateRef}
        style={{ left: "47.1%", top: "36.4%", width: "1.7%", height: "6.6%" }}
        aria-hidden="true"
      />
      <span
        className="iso-note"
        ref={noteRef}
        style={{ left: "46.2%", top: "40%", width: "2.2%", height: "3.4%" }}
        aria-hidden="true"
      />

      <Hotspot
        hotspotRef={wallRef}
        x={52}
        y={13}
        w={23}
        h={24}
        label="Examine the scratches on the wall"
        onClick={scratching}
      />
      <Hotspot x={46.2} y={35.2} w={3.8} h={11.5} label="Try the door handle" onClick={handle} />
      <Hotspot
        x={24}
        y={74}
        w={45}
        h={24}
        label="Read the papers on the floor"
        onClick={() => experience.set({ record: "observation" })}
      />
    </SceneStage>
  );
}
