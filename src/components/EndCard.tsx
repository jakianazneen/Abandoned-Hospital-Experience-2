import { useEffect, useRef } from "react";
import gsap from "gsap";

/** Shown after the final fade to black. */
export default function EndCard() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 4, ease: "power1.inOut" });
    gsap.fromTo(
      el.querySelectorAll("[data-rise]"),
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 2.2, stagger: 0.5, delay: 1.4, ease: "power2.out" },
    );
  }, []);

  return (
    <div className="end" ref={ref}>
      <p className="end__ward" data-rise>
        Ward 13
      </p>
      <h2 className="end__line" data-rise>
        There was no discharge.
      </h2>
      <p className="end__sub" data-rise>
        Some patients never left…
      </p>
      <button
        type="button"
        className="end__btn"
        data-rise
        onClick={() => window.location.reload()}
      >
        Return to the entrance
      </button>
    </div>
  );
}
