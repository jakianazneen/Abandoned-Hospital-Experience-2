import { useEffect, useState } from "react";

export type KeyMode = "silhouette" | "cutout" | "emissive";

const cache = new Map<string, Promise<string>>();
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const toByte = (v: number) => Math.max(0, Math.min(255, v));

/**
 * Turns a studio-style image (subject on white or on black) into a clean
 * alpha sprite by keying on luminance. This is how the wheelchair, the nurse
 * and the final figure are composited into the photographs without any
 * visible edges.
 */
export function keyImage(src: string, mode: KeyMode): Promise<string> {
  const key = `${mode}:${src}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const job = new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("2D canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const image = ctx.getImageData(0, 0, w, h);
      const px = image.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (mode === "silhouette") {
          px[i] = 4;
          px[i + 1] = 5;
          px[i + 2] = 6;
          px[i + 3] = clamp01((0.9 - lum) / 0.55) * 255;
        } else if (mode === "cutout") {
          const a = clamp01((0.97 - lum) / 0.1);
          if (a <= 0) {
            px[i + 3] = 0;
          } else {
            // Remove the white the edge pixels were blended with.
            px[i] = toByte((r - (1 - a) * 255) / a);
            px[i + 1] = toByte((g - (1 - a) * 255) / a);
            px[i + 2] = toByte((b - (1 - a) * 255) / a);
            px[i + 3] = a * 255;
          }
        } else {
          px[i + 3] = clamp01((lum - 0.035) / 0.2) * 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });

  cache.set(key, job);
  return job;
}

export function useKeyed(src: string, mode: KeyMode): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    keyImage(src, mode)
      .then((result) => {
        if (alive) setUrl(result);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [src, mode]);
  return url;
}
