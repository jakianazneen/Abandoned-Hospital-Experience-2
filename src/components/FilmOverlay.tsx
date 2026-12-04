/** Grain, vignette and letterbox bars: the "camera" between the visitor and the hospital. */
export default function FilmOverlay() {
  return (
    <>
      <div className="film-grain" aria-hidden="true" />
      <div className="film-vignette" aria-hidden="true" />
      <div className="letterbox letterbox--top" aria-hidden="true" />
      <div className="letterbox letterbox--bottom" aria-hidden="true" />
    </>
  );
}
