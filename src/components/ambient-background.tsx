"use client";

import { useEffect, useRef } from "react";
import { usePortal } from "@/lib/portal-store";

interface StarDot {
  x: number;
  y: number;
  /** Pinpoint dot radius in CSS px (~0.8px to 2.2px) */
  r: number;
  /** Downward drift speed in px/sec */
  speedY: number;
  /** Subtle depth factor (0.2..1.0) for gentle parallax */
  depth: number;
  /** Sine-wave blink speed (rad/ms) */
  blinkSpeed: number;
  /** Staggered phase offset */
  phase: number;
  /** Peak opacity scaling per star */
  weight: number;
  /** Dark/light RGB tint */
  rgbDark: string;
  rgbLight: string;
}

const DARK_PALETTE = [
  "248, 250, 252", // crisp white
  "248, 250, 252", // crisp white (weighted)
  "224, 242, 254", // pale ice-blue
  "186, 230, 253", // soft ice-blue
  "196, 181, 253", // faint violet-blue
  "165, 180, 252", // soft indigo-blue
];

const LIGHT_PALETTE = [
  "15, 23, 42", // dark slate pinpoint
  "30, 41, 59", // muted slate pinpoint
  "79, 70, 229", // subtle indigo pinpoint
];

function createStarDots(width: number, height: number, count: number): StarDot[] {
  return Array.from({ length: count }, () => {
    const depth = 0.2 + Math.random() * 0.8;
    // Small dots weighted toward ~0.8px–1.6px, occasional crisp dots up to 2.2px
    const r = Math.random() > 0.84 ? 1.55 + Math.random() * 0.65 : 0.8 + Math.random() * 0.75;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      r,
      // Smooth slow downward drift (7px/s far -> ~24px/s near)
      speedY: 7 + depth * 17,
      depth,
      // Gentle staggered blink cycle (~2.5s to ~7s per cycle)
      blinkSpeed: 0.0009 + Math.random() * 0.0016,
      phase: Math.random() * Math.PI * 2,
      weight: 0.78 + Math.random() * 0.22,
      rgbDark: DARK_PALETTE[Math.floor(Math.random() * DARK_PALETTE.length)],
      rgbLight: LIGHT_PALETTE[Math.floor(Math.random() * LIGHT_PALETTE.length)],
    };
  });
}

export function AmbientBackground() {
  const { state } = usePortal();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReduced = Boolean(motionQuery?.matches);

    let animId = 0;
    let lastTime = 0;
    let width = 0;
    let height = 0;
    let stars: StarDot[] = [];

    // Subtle pointer & scroll parallax state
    let targetPx = 0;
    let currentPx = 0;
    let scrollY = window.scrollY || 0;
    let currentScrollY = scrollY;

    const isDark = state.theme === "dark";

    const drawDots = (timeMs: number, dtSec: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        currentPx += (targetPx - currentPx) * 0.04;
        currentScrollY += (scrollY - currentScrollY) * 0.05;
      }

      for (const s of stars) {
        if (animate && dtSec > 0) {
          s.y += s.speedY * dtSec;
          if (s.y > height + 4) {
            s.y = -4;
            s.x = Math.random() * width;
          }
        }

        // Gentle parallax nudge wrapped horizontally & vertically
        const pxShift = animate ? currentPx * s.depth * 10 : 0;
        const pyShift = animate ? -currentScrollY * s.depth * 0.025 : 0;

        let drawX = (s.x + pxShift) % width;
        if (drawX < 0) drawX += width;

        const spanY = height + 8;
        let drawY = ((s.y + 4 + pyShift) % spanY + spanY) % spanY - 4;

        // Soft sine-wave blinking:
        // - Total Black mode: ~0.20 to ~0.85 crisp luminous pinpoints
        // - Total White mode: ~0.28 to ~0.55 subtle dark-slate/indigo pinpoints
        const sine01 = 0.5 + 0.5 * Math.sin(timeMs * s.blinkSpeed + s.phase);
        const alpha = isDark
          ? (animate ? 0.2 + 0.65 * sine01 : 0.55) * s.weight
          : animate
            ? 0.28 + 0.27 * sine01
            : 0.4;

        const rgb = isDark ? s.rgbDark : s.rgbLight;

        // Soft radial falloff dot (no square pixels, no heavy glow halo)
        const grad = ctx.createRadialGradient(drawX, drawY, 0, drawX, drawY, s.r);
        grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.48).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(drawX, drawY, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const prevW = width || nextW;
      const prevH = height || nextH;

      width = nextW;
      height = nextH;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(200, Math.max(70, Math.floor((width * height) / 8600)));

      if (stars.length === 0) {
        stars = createStarDots(width, height, targetCount);
      } else {
        // Proportionally reposition existing stars on resize
        const sx = width / prevW;
        const sy = height / prevH;
        for (const s of stars) {
          s.x *= sx;
          s.y *= sy;
        }
        if (stars.length < targetCount) {
          stars = stars.concat(createStarDots(width, height, targetCount - stars.length));
        } else if (stars.length > targetCount) {
          stars = stars.slice(0, targetCount);
        }
      }

      if (prefersReduced || document.hidden) {
        drawDots(0, 0, false);
      }
    };

    const stopLoop = () => {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = 0;
      }
      lastTime = 0;
    };

    const tick = (timeMs: number) => {
      if (document.hidden || prefersReduced) {
        stopLoop();
        return;
      }
      const dtSec = lastTime > 0 ? Math.min((timeMs - lastTime) / 1000, 0.064) : 0;
      lastTime = timeMs;
      drawDots(timeMs, dtSec, true);
      animId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      if (prefersReduced) {
        drawDots(0, 0, false);
        return;
      }
      if (!document.hidden) {
        animId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (prefersReduced || width === 0) return;
      targetPx = (e.clientX / width - 0.5) * 2;
    };

    const onScroll = () => {
      if (prefersReduced) return;
      scrollY = window.scrollY || 0;
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
      if (prefersReduced) {
        stopLoop();
        drawDots(0, 0, false);
      } else {
        startLoop();
      }
    };

    resize();
    startLoop();

    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.addEventListener?.("change", onMotionChange);

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery?.removeEventListener?.("change", onMotionChange);
    };
  }, [state.theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="msn-starfield-layer no-print"
    />
  );
}
