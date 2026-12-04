import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import clsx from "clsx";
import { RECORDS } from "../data/records";
import { paperImg } from "../data/scenes";
import { experience, useExperience } from "../state/experience";
import { useAudio } from "./HorrorAudioController";

/**
 * An old patient record, shown on a sheet of stained paper.
 * Focus moves to the close button, Tab is trapped and Escape closes it.
 */
export default function RecordModal() {
  const id = useExperience((state) => state.record);
  const audio = useAudio();
  const [shown, setShown] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (id) {
      setShown(id);
      audio.play("paper", { volume: 0.5 });
    } else {
      setShown(null);
    }
  }, [id, audio]);

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!shown || !el) return;
    gsap.fromTo(
      el,
      { opacity: 0, y: 36, rotation: -5, scale: 0.96 },
      { opacity: 1, y: 0, rotation: -1.1, scale: 1, duration: 0.75, ease: "power3.out" },
    );
    closeRef.current?.focus();
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        experience.set({ record: null });
      } else if (event.key === "Tab") {
        event.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);

  if (!shown) return null;
  const record = RECORDS[shown];
  if (!record) return null;

  const close = () => {
    const el = sheetRef.current;
    if (!el) {
      experience.set({ record: null });
      return;
    }
    gsap.to(el, {
      opacity: 0,
      y: 14,
      duration: 0.35,
      ease: "power1.in",
      onComplete: () => experience.set({ record: null }),
    });
  };

  return (
    <div className="record-backdrop" onClick={close}>
      <div
        className="record-sheet"
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="record-paper" style={{ backgroundImage: `url(${paperImg})` }}>
          <header className="record-head">
            <p className="record-hospital">{record.heading}</p>
            <h2 id="record-title" className="record-title">
              {record.sub}
            </h2>
            <p className="record-ref">
              <span>{record.ref}</span>
              <span>{record.date}</span>
            </p>
          </header>
          <div className="record-body">
            {record.lines.map((line, index) => (
              <p key={index} className={clsx("record-line", line.hand && "is-hand")}>
                {line.k && <span className="record-key">{line.k}</span>}
                <span className="record-value">{line.v}</span>
              </p>
            ))}
          </div>
          <p className="record-stamp" aria-hidden="true">
            {record.stamp}
          </p>
          <button ref={closeRef} type="button" className="record-close" onClick={close}>
            Put it back
          </button>
        </div>
      </div>
    </div>
  );
}
