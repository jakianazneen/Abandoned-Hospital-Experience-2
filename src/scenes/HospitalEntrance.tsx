import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import { Glow, useLights } from "../components/Light";
import { useAudio } from "../components/HorrorAudioController";
import { SCENES } from "../data/scenes";
import { experience, useExperience } from "../state/experience";
import { setBlackout } from "../state/stage";
import type { SceneProps } from "../types/hospital";

const scene = SCENES[0];
const wardImage = SCENES[1].background;

/** The double doors, in percent of the photograph. */
const DOOR = { x: 44.8, y: 34.0, w: 14.0, h: 39.8 };

/**
 * Scene 00 — outside.
 *
 * A flickering lamp, fog, a rusted sign, and one door. Clicking the door
 * swings the leaves inward (the leaves are real pixels of the photograph,
 * rotated in 3D), then pushes the camera through the dark doorway.
 */
export default function HospitalEntrance({ active }: SceneProps) {
  const audio = useAudio();
  const phase = useExperience((state) => state.phase);
  const lights = useLights([{ x: 50.6, y: 39, r: 15, flicker: "lamp" }]);
  const zoomRef = useRef<HTMLDivElement>(null);
  const leafL = useRef<HTMLDivElement>(null);
  const leafR = useRef<HTMLDivElement>(null);
  const shadeL = useRef<HTMLSpanElement>(null);
  const shadeR = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const fogRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    gsap.to(lights[0], { power: 0.62, duration: 3, ease: "power1.inOut" });
  }, [lights]);

  useEffect(() => {
    const el = titleRef.current;
    if (phase !== "entrance" || !el) return;
    gsap.fromTo(
      el.querySelectorAll("[data-rise]"),
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 2.6, stagger: 0.55, ease: "power2.out" },
    );
  }, [phase]);

  const open = () => {
    if (started.current) return;
    started.current = true;
    setOpened(true);
    experience.set({ hint: null });
    audio.play("doorCreak", { volume: 0.95 });

    const reduce = experience.get().reduceMotion;
    const zoomEl = zoomRef.current;
    const plate = zoomEl?.querySelector<HTMLElement>(".scene-plate");
    let origin = "50% 50%";
    if (plate) {
      const rect = plate.getBoundingClientRect();
      origin = `${rect.width * 0.518}px ${rect.height * 0.54}px`;
    }
    const inners = zoomEl?.querySelectorAll(".scene-plate-inner") ?? [];

    gsap
      .timeline()
      .to(titleRef.current, { opacity: 0, y: -14, duration: 1.4, ease: "power2.inOut" }, 0)
      .to(markerRef.current, { opacity: 0, scale: 1.8, duration: 0.5, ease: "power1.out" }, 0)
      .to(fogRef.current, { opacity: 0.5, duration: 3 }, 0)
      .to(leafL.current, { rotateY: 80, duration: 2.8, ease: "power2.inOut" }, 0.25)
      .to(leafR.current, { rotateY: -80, duration: 2.8, ease: "power2.inOut" }, 0.25)
      .to([shadeL.current, shadeR.current], { opacity: 0.92, duration: 2.8, ease: "power1.in" }, 0.25)
      .to(lights[0], { power: 0.3, duration: 2.6, ease: "power1.inOut" }, 0.4)
      .to(inners, { scale: reduce ? 1.5 : 4.4, duration: 3.1, ease: "power2.in", transformOrigin: origin }, 2.3)
      .add(() => setBlackout(1, 1.1, "power1.in"), 4.0)
      .add(() => experience.set({ entered: true }), 5.4);
  };

  const leafStyle = (isLeft: boolean) => ({
    backgroundImage: `url(${scene.background})`,
    backgroundPosition: `calc(var(--pw) * ${-(isLeft ? DOOR.x : DOOR.x + DOOR.w / 2) / 100}) calc(var(--ph) * ${-DOOR.y / 100})`,
  });

  return (
    <SceneStage
      scene={scene}
      active={active}
      lights={lights}
      zoomRef={zoomRef}
      glow={
        <>
          <Glow x={51} y={26.8} r={2.6} color="rgba(255,216,164,.62)" />
          <Glow x={50.6} y={37} r={16} color="rgba(255,196,136,.07)" />
          <span
            className="door-marker"
            ref={markerRef}
            style={{ left: "51.8%", top: "55%" }}
            aria-hidden="true"
          />
        </>
      }
      overlay={
        <div className="entrance-title" ref={titleRef}>
          <p className="entrance-title__meta" data-rise>
            Ward 13 · Established 1897 · Closed forever
          </p>
          <h1 className="entrance-title__name" data-rise>
            The Abandoned Hospital
          </h1>
          <p className="entrance-title__sub" data-rise>
            Some patients never left…
          </p>
        </div>
      }
    >
      <div className="fog" ref={fogRef} aria-hidden="true">
        <span />
        <span />
      </div>

      <svg
        className="ward-sign"
        viewBox="0 0 420 140"
        style={{ left: "43.2%", top: "8.2%", width: "15.2%", height: "8.6%" }}
        role="img"
        aria-label="A rusted sign reading Ward 13"
      >
        <defs>
          <filter id="ward-rust" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.03 0.06" numOctaves="4" seed="11" />
            <feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.17  0 0 0 0 0.07  0 0 0 2.8 -1.1" />
          </filter>
          <filter id="ward-chip" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="3" seed="4" />
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 6 -1.7" />
          </filter>
          <mask id="ward-chip-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="420" height="140">
            <rect width="420" height="140" fill="#fff" filter="url(#ward-chip)" />
          </mask>
        </defs>
        <rect x="3" y="3" width="414" height="134" rx="6" fill="#191715" />
        <rect x="3" y="3" width="414" height="134" rx="6" filter="url(#ward-rust)" opacity="0.92" />
        <text
          x="210"
          y="93"
          textAnchor="middle"
          fontFamily="Cinzel, 'Times New Roman', serif"
          fontWeight={600}
          fontSize="68"
          letterSpacing="12"
          fill="#b3ab99"
          mask="url(#ward-chip-mask)"
        >
          WARD 13
        </text>
        <rect x="3" y="3" width="414" height="134" rx="6" fill="none" stroke="#0c0b0a" strokeWidth="5" />
        <rect x="9" y="9" width="402" height="122" rx="3" fill="none" stroke="rgba(160,150,130,.18)" strokeWidth="1.5" />
        {[
          [20, 20],
          [400, 20],
          [20, 120],
          [400, 120],
        ].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="5" fill="#0d0c0b" />
            <circle cx={cx - 1} cy={cy - 1} r="2" fill="rgba(190,180,160,.35)" />
          </g>
        ))}
      </svg>

      <div
        className="door-portal"
        style={{ left: `${DOOR.x}%`, top: `${DOOR.y}%`, width: `${DOOR.w}%`, height: `${DOOR.h}%` }}
      >
        <div className="door-void" aria-hidden="true">
          <img src={wardImage} alt="" draggable={false} />
        </div>
        <div className="door-leaf door-leaf--l" ref={leafL} style={leafStyle(true)}>
          <span className="door-shade" ref={shadeL} />
        </div>
        <div className="door-leaf door-leaf--r" ref={leafR} style={leafStyle(false)}>
          <span className="door-shade" ref={shadeR} />
        </div>
      </div>

      <Hotspot
        x={44}
        y={33}
        w={15.6}
        h={42}
        label="Open the hospital door"
        onClick={open}
        disabled={opened}
        marker={false}
      />

    </SceneStage>
  );
}
