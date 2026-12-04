import { useEffect, useRef } from "react";
import gsap from "gsap";
import SceneStage from "../components/SceneStage";
import Hotspot from "../components/Hotspot";
import { Glow, useLights } from "../components/Light";
import { useAudio } from "../components/HorrorAudioController";
import { useKeyed } from "../components/KeyedImage";
import { flashlight } from "../hooks/useFlashlight";
import { SCENES, nurseImg } from "../data/scenes";
import { experience } from "../state/experience";
import { progressBus } from "../state/stage";
import type { Voice } from "../audio/HorrorAudio";
import type { SceneProps } from "../types/hospital";

const scene = SCENES[3];

/** Where she stands each time: far end, mid-corridor, right in front. */
const POSITIONS = [
  { x: 63.3, bottom: 51.9, h: 9.6 },
  { x: 64.5, bottom: 63.8, h: 26 },
  { x: 56.5, bottom: 75, h: 46 },
];
const BASE_POWER = [0.5, 0.3, 0.42];

/**
 * Scene 03 — the nurse corridor.
 *
 * Footsteps start far away. A figure stands at the end of the corridor and
 * does not move. When the beam finds her the tubes stutter and she is gone.
 * Look back up the page and she is closer. She is never there when the
 * lights are steady.
 */
export default function NurseCorridor({ active }: SceneProps) {
  const audio = useAudio();
  const lights = useLights([
    { x: 61.7, y: 34, r: 13, flicker: "tube" },
    { x: 63.6, y: 41, r: 8 },
    { x: 64.6, y: 46.5, r: 5.5 },
  ]);
  const figure = useKeyed(nurseImg, "silhouette");
  const figRef = useRef<HTMLImageElement>(null);
  const tubesRef = useRef<HTMLDivElement>(null);
  const endGlowRef = useRef<HTMLDivElement>(null);
  const state = useRef({
    stage: 0,
    busy: false,
    lit: 0,
    max: 0,
    closer: false,
    final: false,
    steps: null as Voice | null,
  });

  useEffect(() => {
    const fig = figRef.current;
    if (!active || !fig) return;
    const s = state.current;
    const tubes = tubesRef.current;
    const endGlow = endGlowRef.current;
    const calm = () => experience.get().reduceMotion;

    const appear = (n: number) => {
      s.stage = n;
      s.lit = 0;
      const p = POSITIONS[n - 1];
      gsap.set(fig, { left: `${p.x}%`, bottom: `${p.bottom}%`, height: `${p.h}%` });
      gsap.to(fig, {
        opacity: 0.95,
        duration: n === 1 ? 1.8 : n === 2 ? 0.8 : 0.1,
        ease: "power1.out",
        overwrite: true,
      });
      // At the far end the photograph is black, so she needs a cold light
      // behind her to be seen at all.
      if (n === 1) gsap.to(endGlow, { opacity: 1, duration: 2.2, ease: "power1.out" });
    };
    const vanish = () => {
      s.stage = 0;
      gsap.to(fig, { opacity: 0, duration: 0.12, overwrite: true });
      gsap.to(endGlow, { opacity: 0, duration: 0.1 });
    };
    const lightsOut = (then: () => void) => {
      if (s.busy) return;
      s.busy = true;
      audio.play("buzz", { volume: 0.6 });
      flashlight.flicker(calm() ? 0.5 : 1.5, calm() ? 0.3 : 0.85);
      const tl = gsap.timeline({
        onComplete: () => {
          s.busy = false;
          gsap.to(lights, { power: (i: number) => BASE_POWER[i], duration: 0.4 });
          gsap.to(tubes, { opacity: 1, duration: 0.4 });
          then();
        },
      });
      if (calm()) {
        tl.to(lights, { power: 0, duration: 0.4 }).to(tubes, { opacity: 0.1, duration: 0.4 }, 0);
      } else {
        for (let i = 0; i < 8; i++) {
          const on = i % 2 === 0;
          tl.to(lights, { power: (k: number) => (on ? BASE_POWER[k] * 1.2 : 0.02), duration: 0.02 }, i * 0.17)
            .to(tubes, { opacity: on ? 1 : 0.15, duration: 0.02 }, i * 0.17);
        }
        tl.to(lights, { power: 0, duration: 0.03 }, 1.4).to(tubes, { opacity: 0, duration: 0.03 }, 1.4);
      }
    };
    const finalAppearance = () => {
      if (s.final) return;
      s.final = true;
      gsap.delayedCall(2.4, () => {
        appear(3);
        audio.play("sting", { volume: 0.5 });
        audio.play("impact", { volume: 0.35, rate: 1.3 });
        flashlight.flicker(0.7, 0.7);
        audio.stop(s.steps, 1500);
        gsap.delayedCall(2.2, () => {
          if (s.stage === 3) vanish();
        });
      });
    };

    if (!s.busy) gsap.to(lights, { power: (i: number) => BASE_POWER[i], duration: 1.2 });
    const buzz = audio.loop("buzz", { volume: 0.1, fadeIn: 1500 });
    const calls: gsap.core.Tween[] = [];

    if (!experience.flag("nurse.seen")) {
      calls.push(
        gsap.delayedCall(3.2, () => {
          s.steps = audio.loop("footsteps", { volume: 0.06, fadeIn: 4000, rate: 0.92 });
          audio.fadeTo(s.steps, 0.22, 9000);
        }),
        gsap.delayedCall(6.5, () => {
          experience.setFlag("nurse.seen");
          appear(1);
          audio.play("sting", { volume: 0.2 });
        }),
        gsap.delayedCall(19, () => {
          if (s.stage === 1) lightsOut(vanish);
        }),
      );
    } else if (!s.final) {
      calls.push(
        gsap.delayedCall(1.5, () => {
          s.steps = audio.loop("footsteps", { volume: 0.12, fadeIn: 2500, rate: 0.96 });
        }),
      );
    }

    // "When the visitor looks back, she may be closer."
    const unsubscribe = progressBus.subscribe("nurse-corridor", (progress) => {
      s.max = Math.max(s.max, progress);
      if (!experience.flag("nurse.seen") || s.closer || s.stage !== 0 || s.busy) return;
      const lookedBack = s.max > 0.5 && progress < s.max - 0.2;
      if (lookedBack || progress > 0.72) {
        s.closer = true;
        appear(2);
        audio.fadeTo(s.steps, 0.45, 1500);
        audio.play("sting", { volume: 0.3 });
      }
    });

    // Catching her in the beam makes the lights fail.
    const off = flashlight.onFrame((light, _time, dt) => {
      if (s.stage === 0 || s.busy) return;
      const r = fig.getBoundingClientRect();
      const d = Math.hypot(light.x - (r.left + r.width / 2), light.y - (r.top + r.height * 0.4));
      s.lit = d < light.radius * 0.55 ? s.lit + dt : Math.max(0, s.lit - dt);
      if (s.lit < (s.stage === 3 ? 0.2 : 1.1)) return;
      if (s.stage < 3) {
        lightsOut(() => {
          vanish();
          if (s.closer) finalAppearance();
        });
      } else {
        vanish();
      }
    });

    return () => {
      audio.stop(buzz, 600);
      audio.stop(s.steps, 600);
      s.steps = null;
      calls.forEach((call) => call.kill());
      unsubscribe();
      off();
      gsap.killTweensOf(fig);
      gsap.killTweensOf(endGlow);
    };
  }, [active, figure, audio, lights]);

  const locked = () => audio.play("rattle", { volume: 0.45, rate: 0.85 });

  return (
    <SceneStage
      scene={scene}
      active={active}
      lights={lights}
      glow={
        <>
          <div className="corridor-tubes" ref={tubesRef}>
            <Glow x={61.7} y={25.7} r={5.5} color="rgba(196,220,255,.5)" />
            <Glow x={61.7} y={30} r={16} color="rgba(170,205,255,.06)" />
            <Glow x={64} y={35.4} r={3.2} color="rgba(196,220,255,.4)" />
            <Glow x={65.2} y={39.6} r={2} color="rgba(196,220,255,.3)" />
          </div>
          <div className="corridor-end" ref={endGlowRef}>
            <Glow x={63.3} y={45.2} r={6.5} color="rgba(158,188,208,.46)" />
          </div>
          {figure && <img ref={figRef} className="nurse-figure" src={figure} alt="" draggable={false} />}
        </>
      }
    >
      <Hotspot
        x={12.5}
        y={26}
        w={25}
        h={63}
        label="Search the nurse station"
        onClick={() => experience.set({ record: "orders" })}
      />
      <Hotspot x={38} y={21} w={5} h={51} label="Try the examination room door" onClick={locked} />
      <Hotspot x={79.5} y={14} w={4.5} h={64} label="Try the examination room door" onClick={locked} />
    </SceneStage>
  );
}
