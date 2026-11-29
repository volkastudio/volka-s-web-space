import createGlobe from "cobe";
import type { Arc, Globe, Marker } from "cobe";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type NetworkGlobeProps = {
  markers: Marker[];
  arcs?: Arc[];
  /** Longitude the globe faces when it first appears. */
  focusLng?: number;
  /** Tilt toward the viewer, in radians. */
  theta?: number;
  className?: string;
};

/** The rotation (phi) that turns a longitude to face the viewer. */
const facingPhi = (lng: number) => (3 * Math.PI) / 2 - (lng * Math.PI) / 180;

const SPIN_RAD_PER_SECOND = 0.09; // about one turn a minute
const DRAG_FRICTION = 0.94; // per frame

/**
 * A quiet, decorative WebGL globe (cobe v2).
 * - Drifts slowly; pauses when off screen, when the tab is hidden, or while dragged.
 * - Drag or swipe to turn it. Vertical page scroll still works on touch.
 * - Static under prefers-reduced-motion.
 * - If WebGL is unavailable, the soft gradient disc behind the canvas stays.
 * Purely visual, so it is hidden from assistive technology.
 */
export function NetworkGlobe({
  markers,
  arcs = [],
  focusLng = 0,
  theta = 0.34,
  className,
}: NetworkGlobeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab";
    host.appendChild(canvas);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let size = Math.round(host.clientWidth) || 480;
    let phi = facingPhi(focusLng);
    let velocity = 0;
    let dragging = false;
    let lastX = 0;
    let raf = 0;
    let last = 0;
    let onScreen = true;

    let globe: Globe | null = null;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: size,
        height: size,
        phi,
        theta,
        dark: 1,
        diffuse: 1.25,
        mapSamples: 16000,
        mapBrightness: 5,
        baseColor: [0.07, 0.2, 0.17],
        markerColor: [0.83, 0.64, 0.45],
        glowColor: [0.12, 0.34, 0.27],
        markers,
        markerElevation: 0.02,
        arcs,
        arcColor: [0.66, 0.83, 0.73],
        arcWidth: 0.5,
        arcHeight: 0.28,
      });
    } catch {
      canvas.remove();
      return;
    }
    const g = globe;

    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;

      if (!dragging) {
        if (Math.abs(velocity) > 1e-4) {
          phi += velocity;
          velocity *= DRAG_FRICTION;
        } else {
          velocity = 0;
          if (!reduce) phi += SPIN_RAD_PER_SECOND * dt;
        }
      }
      g.update({ phi, theta });

      const moving = dragging || Math.abs(velocity) > 1e-4 || !reduce;
      if (moving && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    kick();

    const onDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      velocity = 0;
      canvas.style.cursor = "grabbing";
      canvas.setPointerCapture(event.pointerId);
      kick();
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const delta = ((event.clientX - lastX) / size) * 2.4;
      lastX = event.clientX;
      phi += delta;
      velocity = delta;
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = "grab";
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      kick();
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    const resize = new ResizeObserver(() => {
      const next = Math.round(host.clientWidth);
      if (next > 0 && next !== size) {
        size = next;
        g.update({ width: size, height: size });
        kick();
      }
    });
    resize.observe(host);

    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
      if (onScreen) kick();
    });
    visibility.observe(host);

    const onVisibility = () => {
      if (!document.hidden) kick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      g.destroy();
      canvas.remove();
    };
  }, [markers, arcs, focusLng, theta, reduce]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={cn(
        "relative aspect-square w-full rounded-full",
        "bg-[radial-gradient(circle_at_50%_45%,oklch(0.32_0.06_170/0.55),transparent_68%)]",
        className,
      )}
    />
  );
}
