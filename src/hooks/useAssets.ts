import { useEffect } from "react";
import { SCENES, wheelchairImg, nurseImg, figureImg, paperImg } from "../data/scenes";
import { keyImage } from "../components/KeyedImage";
import { horrorAudio } from "../audio/HorrorAudio";
import { experience } from "../state/experience";

let loading: Promise<void> | null = null;

/**
 * Preloads every photograph, prepares the sprite cut-outs and synthesises the
 * sound library before the visitor is allowed through the gate. Everything is
 * local, so this also guarantees that no scene ever flashes a missing asset.
 */
function load() {
  if (loading) return loading;
  loading = (async () => {
    const urls = [...SCENES.map((scene) => scene.background), wheelchairImg, nurseImg, figureImg, paperImg];
    const total = urls.length + 2;
    let done = 0;
    const tick = () => {
      done += 1;
      experience.set({ loadProgress: done / total });
    };

    const images = urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            tick();
            resolve();
          };
          img.onerror = () => {
            tick();
            resolve();
          };
          img.src = url;
        }),
    );
    const audio = horrorAudio.prepare().then(tick, tick);
    const sprites = Promise.all([
      keyImage(nurseImg, "silhouette"),
      keyImage(wheelchairImg, "cutout"),
      keyImage(figureImg, "emissive"),
    ]).then(tick, tick);

    await Promise.all([...images, audio, sprites]);
    experience.set({ loadProgress: 1, phase: "gate" });
  })();
  return loading;
}

export function useAssets() {
  useEffect(() => {
    void load();
  }, []);
}
