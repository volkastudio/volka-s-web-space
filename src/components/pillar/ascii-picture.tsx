import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type AsciiPictureProps = {
  /** Same-origin image (a file in /public). */
  src: string;
  /** Dots across the picture. More columns = finer, closer to the photograph. */
  columns?: number | undefined;
  /** Smallest spacing between dots in CSS px, so they stay visible on a phone. */
  minCell?: number | undefined;
  /** Colour of the dots. The background is the page's forest black. */
  dotColor?: string | undefined;
  /** 0 = keep the top of the photograph, 1 = keep the bottom, when it has to be cropped. */
  focusY?: number | undefined;
  className?: string | undefined;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A photograph redrawn as a field of dots: the brighter the area, the bigger the dot.
 *
 * It is drawn once on a canvas (no text in the page, no per-frame work after the entrance), from
 * the same image file, so there is nothing extra to download. The dots appear as a wave from left
 * to right the first time the picture scrolls into view; with reduced motion they are simply there.
 *
 * The contrast is stretched automatically (2nd to 98th percentile of brightness), so any picture
 * gives a readable result without tuning. Decorative: hidden from assistive technology.
 */
export function AsciiPicture({
  src,
  columns = 220,
  minCell = 4.5,
  dotColor = "#E8E3D3",
  focusY = 0.4,
  className,
}: AsciiPictureProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let image: HTMLImageElement | null = null;
    let raf = 0;
    let started = false;
    let grid = { cols: 0, rows: 0, cell: 0, w: 0, h: 0, dpr: 1, levels: new Float32Array(0) };

    const sample = () => {
      if (!image) return false;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return false;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      const cell = Math.max(minCell, w / columns);
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);

      // Crop like object-fit: cover.
      const iw = image.naturalWidth;
      const ih = image.naturalHeight;
      const scale = Math.max(w / iw, h / ih);
      const sw = w / scale;
      const sh = h / scale;
      const sx = (iw - sw) / 2;
      const sy = (ih - sh) * focusY;

      // Shrink in two steps so a large photograph does not alias.
      const mid = document.createElement("canvas");
      mid.width = cols * 4;
      mid.height = rows * 4;
      const midCtx = mid.getContext("2d");
      const small = document.createElement("canvas");
      small.width = cols;
      small.height = rows;
      const smallCtx = small.getContext("2d", { willReadFrequently: true });
      if (!midCtx || !smallCtx) return false;
      midCtx.imageSmoothingQuality = "high";
      smallCtx.imageSmoothingQuality = "high";
      midCtx.drawImage(image, sx, sy, sw, sh, 0, 0, mid.width, mid.height);
      smallCtx.drawImage(mid, 0, 0, cols, rows);

      const { data } = smallCtx.getImageData(0, 0, cols, rows);
      const lum = new Float32Array(cols * rows);
      for (let i = 0; i < lum.length; i++) {
        const o = i * 4;
        lum[i] = (0.2126 * (data[o] ?? 0) + 0.7152 * (data[o + 1] ?? 0) + 0.0722 * (data[o + 2] ?? 0)) / 255;
      }

      // Stretch the contrast so the darkest areas are empty and the brightest are full dots.
      const sorted = Float32Array.from(lum).sort();
      const lo = sorted[Math.floor(sorted.length * 0.02)] ?? 0;
      const hi = sorted[Math.floor(sorted.length * 0.98)] ?? 1;
      const range = Math.max(hi - lo, 0.05);
      const levels = new Float32Array(lum.length);
      for (let i = 0; i < lum.length; i++) {
        levels[i] = Math.pow(clamp(((lum[i] ?? 0) - lo) / range, 0, 1), 1.1);
      }

      grid = { cols, rows, cell, w, h, dpr, levels };
      return true;
    };

    const draw = (progress: number) => {
      const { cols, rows, cell, w, h, dpr, levels } = grid;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = dotColor;

      const maxRadius = cell * 0.5 * 0.92;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * cell;
        const shift = (r & 1 ? 0.25 : -0.25) * cell;
        for (let c = 0; c < cols; c++) {
          let local = 1;
          if (progress < 1) {
            const delay = (c / cols) * 0.55;
            const t = clamp((progress - delay) / 0.45, 0, 1);
            local = 1 - Math.pow(1 - t, 3);
          }
          // Dot area follows brightness.
          const radius = maxRadius * Math.sqrt(levels[r * cols + c] ?? 0) * local;
          if (radius < 0.45) continue;
          const x = (c + 0.5) * cell + shift;
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    const play = () => {
      if (!sample()) return;
      if (reduce) {
        draw(1);
        return;
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        const progress = clamp((now - t0) / 1600, 0, 1);
        draw(progress);
        if (progress < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const load = () => {
      if (started) return;
      started = true;
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        image = img;
        play();
      };
      img.src = src;
    };

    // Nothing is fetched or drawn until the picture is close to the screen.
    const visible = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          load();
          visible.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    visible.observe(wrap);

    const resize = new ResizeObserver(() => {
      if (!image) return;
      cancelAnimationFrame(raf);
      if (sample()) draw(1);
    });
    resize.observe(wrap);

    return () => {
      visible.disconnect();
      resize.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [src, columns, minCell, dotColor, focusY, reduce]);

  return (
    <div ref={wrapRef} aria-hidden="true" className={cn("absolute inset-0 bg-forest-black", className)}>
      <canvas ref={canvasRef} className="size-full" />
    </div>
  );
}
