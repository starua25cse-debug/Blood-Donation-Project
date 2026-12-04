import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";

export interface CrimsonPulseBackdropProps {
  /** Ref to the host section so pointer interactions work seamlessly across content without blocking links/buttons. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Number of active critical requests to subtly elevate the live pulse cadence. */
  criticalCount?: number;
  /** Optional className for outer positioning overrides. */
  className?: string;
}

interface RedBloodCell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  depth: number;
  tilt: number;
  tiltSpeed: number;
  roll: number;
  rollSpeed: number;
  excitation: number;
  alpha: number;
}

interface PulseRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  opacity: number;
  speed: number;
}

interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

const INTERACTIVE_SELECTOR =
  "a, button, input, select, textarea, label, [role='button'], [role='tab']";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function gaussian(x: number, center: number, width: number): number {
  const diff = (x - center) / width;
  return Math.exp(-0.5 * diff * diff);
}

/**
 * Computes a realistic P-QRS-T cardiac waveform sample for normalized cycle phase [0, 1).
 */
function sampleEcgWaveform(phase: number): number {
  const t = ((phase % 1) + 1) % 1;
  const pWave = 0.14 * gaussian(t, 0.16, 0.032);
  const qDip = -0.15 * gaussian(t, 0.27, 0.01);
  const rSpike = 1.0 * gaussian(t, 0.305, 0.011);
  const sDip = -0.28 * gaussian(t, 0.345, 0.012);
  const tWave = 0.24 * gaussian(t, 0.54, 0.052);
  return pWave + qDip + rSpike + sDip + tWave;
}

function createBloodCell(
  width: number,
  height: number,
  index: number,
): RedBloodCell {
  const depthRoll = (index % 3) / 2; // 0 (far), 0.5 (mid), 1 (near)
  const depth = clamp(depthRoll + (Math.random() - 0.5) * 0.22, 0.08, 1);
  const radius = 11 + depth * 22 + Math.random() * 5;
  const baseVx = (0.14 + depth * 0.26) * (Math.random() > 0.18 ? 1 : -0.6);
  const baseVy = (Math.random() - 0.5) * (0.12 + depth * 0.16);

  return {
    x: Math.random() * Math.max(width, 320),
    y: Math.random() * Math.max(height, 320),
    vx: baseVx,
    vy: baseVy,
    baseVx,
    baseVy,
    radius,
    depth,
    tilt: Math.random() * Math.PI * 2,
    tiltSpeed: 0.006 + Math.random() * 0.01,
    roll: Math.random() * Math.PI * 2,
    rollSpeed: (Math.random() - 0.5) * 0.008,
    excitation: 0,
    alpha: 0.16 + depth * 0.38,
  };
}

function drawErythrocyte(
  ctx: CanvasRenderingContext2D,
  cell: RedBloodCell,
): void {
  const { x, y, radius, tilt, roll, excitation, alpha } = cell;
  const squash = 0.44 + 0.56 * Math.abs(Math.cos(tilt));
  const rimOffset = Math.sin(tilt) * radius * 0.14;
  const effectiveAlpha = clamp(alpha + excitation * 0.26, 0.12, 0.85);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(roll);
  ctx.scale(1, squash);
  ctx.globalAlpha = effectiveAlpha;

  if (excitation > 0.04) {
    const glowGrad = ctx.createRadialGradient(
      0,
      0,
      radius * 0.4,
      0,
      0,
      radius * 1.65,
    );
    glowGrad.addColorStop(0, `rgba(225, 29, 72, ${0.28 * excitation})`);
    glowGrad.addColorStop(1, "rgba(225, 29, 72, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer biconcave disc body
  const bodyGrad = ctx.createRadialGradient(
    -radius * 0.24,
    -radius * 0.24,
    radius * 0.15,
    0,
    0,
    radius,
  );
  bodyGrad.addColorStop(0, "#fb7185");
  bodyGrad.addColorStop(0.42, "#dc2626");
  bodyGrad.addColorStop(0.82, "#b91c1c");
  bodyGrad.addColorStop(1, "#7f1d1d");

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Inner biconcave dimple shadow
  const dimpleGrad = ctx.createRadialGradient(
    0,
    rimOffset,
    radius * 0.05,
    0,
    rimOffset,
    radius * 0.56,
  );
  dimpleGrad.addColorStop(0, "rgba(69, 10, 10, 0.62)");
  dimpleGrad.addColorStop(0.65, "rgba(127, 29, 29, 0.34)");
  dimpleGrad.addColorStop(1, "rgba(185, 28, 28, 0)");

  ctx.fillStyle = dimpleGrad;
  ctx.beginPath();
  ctx.arc(0, rimOffset, radius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // Subtle plasma rim specular highlight
  ctx.strokeStyle = `rgba(255, 241, 242, ${0.34 + excitation * 0.25})`;
  ctx.lineWidth = Math.max(1, radius * 0.09);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, Math.PI * 1.08, Math.PI * 1.64);
  ctx.stroke();

  ctx.restore();
}

function drawEcgRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  headRatio: number,
  bpmBoost: number,
  reducedMotion: boolean,
): void {
  const baselineY = height - 28;
  const amplitude = 16 + bpmBoost * 7;
  const cyclesOnScreen = width < 640 ? 2.1 : 3.4;
  const stepPx = width < 640 ? 4 : 3;

  // Faint clinical baseline track
  ctx.save();
  ctx.strokeStyle = "rgba(220, 38, 38, 0.09)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, baselineY);
  ctx.lineTo(width, baselineY);
  ctx.stroke();

  if (reducedMotion) {
    ctx.strokeStyle = "rgba(220, 38, 38, 0.32)";
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    for (let x = 0; x <= width; x += stepPx) {
      const y =
        baselineY - sampleEcgWaveform((x / width) * cyclesOnScreen) * amplitude;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  const headX = headRatio * width;
  const trailLength = Math.max(180, width * 0.44);
  const startX = Math.max(0, headX - trailLength);

  // Trailing illuminated ECG trace
  const traceGrad = ctx.createLinearGradient(startX, 0, headX, 0);
  traceGrad.addColorStop(0, "rgba(220, 38, 38, 0)");
  traceGrad.addColorStop(0.55, "rgba(220, 38, 38, 0.28)");
  traceGrad.addColorStop(0.92, "rgba(225, 29, 72, 0.78)");
  traceGrad.addColorStop(1, "rgba(244, 63, 94, 0.95)");

  ctx.strokeStyle = traceGrad;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  for (let x = startX; x <= headX; x += stepPx) {
    const y =
      baselineY - sampleEcgWaveform((x / width) * cyclesOnScreen) * amplitude;
    if (x === startX) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Leading pulse beacon dot
  const headY =
    baselineY - sampleEcgWaveform((headX / width) * cyclesOnScreen) * amplitude;
  const beaconGrad = ctx.createRadialGradient(
    headX,
    headY,
    1,
    headX,
    headY,
    12,
  );
  beaconGrad.addColorStop(0, "rgba(225, 29, 72, 0.95)");
  beaconGrad.addColorStop(0.4, "rgba(244, 63, 94, 0.35)");
  beaconGrad.addColorStop(1, "rgba(244, 63, 94, 0)");

  ctx.fillStyle = beaconGrad;
  ctx.beginPath();
  ctx.arc(headX, headY, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(headX, headY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Interactive 60fps Canvas backdrop featuring 3D-tilting biconcave red blood cells,
 * cursor capillary connections, click-triggered heartbeat shockwaves, and a live ECG ribbon.
 */
export const CrimsonPulseBackdrop: React.FC<CrimsonPulseBackdropProps> = ({
  containerRef,
  criticalCount = 0,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cellsRef = useRef<RedBloodCell[]>([]);
  const ripplesRef = useRef<PulseRipple[]>([]);
  const pointerRef = useRef<PointerState>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 1200,
    height: 620,
    dpr: 1,
  });
  const ecgProgressRef = useRef(0);
  const bpmBoostRef = useRef(0);
  const isVisibleRef = useRef(true);

  const baseBpm = 72 + Math.min(criticalCount, 5) * 3;
  const lastReportedDeltaRef = useRef<number>(0);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  const [bpmDelta, setBpmDelta] = useState<number>(0);
  const liveBpm = baseBpm + bpmDelta;

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const spawnPulse = useCallback((x: number, y: number, strength = 1) => {
    const { width, height } = sizeRef.current;
    const maxRadius = Math.hypot(width, height) * 0.46;

    ripplesRef.current.push({
      x,
      y,
      radius: 10,
      maxRadius,
      opacity: 0.55 * strength,
      speed: 6.2,
    });

    if (ripplesRef.current.length > 5) {
      ripplesRef.current.shift();
    }

    bpmBoostRef.current = Math.min(1, bpmBoostRef.current + 0.65 * strength);
    const nextDelta = Math.round(18 * bpmBoostRef.current);
    if (nextDelta !== lastReportedDeltaRef.current) {
      lastReportedDeltaRef.current = nextDelta;
      setBpmDelta(nextDelta);
    }
  }, []);

  // Attach pointer interactions to the parent hero container without blocking UI controls
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const rect = container.getBoundingClientRect();
      pointerRef.current = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        active: true,
      };
    };

    const handlePointerLeave = () => {
      pointerRef.current.active = false;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (reducedMotion) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      const rect = container.getBoundingClientRect();
      spawnPulse(event.clientX - rect.left, event.clientY - rect.top, 1);
    };

    container.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    container.addEventListener("pointerleave", handlePointerLeave, {
      passive: true,
    });
    container.addEventListener("pointerdown", handlePointerDown, {
      passive: true,
    });

    return () => {
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      container.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [containerRef, reducedMotion, spawnPulse]);

  // Observe visibility so off-screen animation never burns CPU/battery
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  // Main Canvas sizing, simulation, and rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const syncDimensions = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(300, Math.round(rect.width));
      const height = Math.max(300, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const targetCount = width < 640 ? 13 : width < 1024 ? 19 : 25;
      if (cellsRef.current.length !== targetCount) {
        cellsRef.current = Array.from({ length: targetCount }, (_, i) =>
          createBloodCell(width, height, i),
        ).sort((a, b) => a.depth - b.depth);
      }
    };

    syncDimensions();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        syncDimensions();
        if (reducedMotion) {
          renderFrame(0);
        }
      });
      resizeObserver.observe(container);
    }

    const renderFrame = (dtRatio: number) => {
      const { width, height, dpr } = sizeRef.current;
      const pointer = pointerRef.current;
      const cells = cellsRef.current;
      const ripples = ripplesRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Ambient crimson plasma glow accents
      const topRightGlow = ctx.createRadialGradient(
        width * 0.84,
        height * 0.16,
        10,
        width * 0.84,
        height * 0.16,
        Math.max(width, height) * 0.42,
      );
      topRightGlow.addColorStop(0, "rgba(225, 29, 72, 0.11)");
      topRightGlow.addColorStop(0.55, "rgba(244, 63, 94, 0.04)");
      topRightGlow.addColorStop(1, "rgba(244, 63, 94, 0)");
      ctx.fillStyle = topRightGlow;
      ctx.fillRect(0, 0, width, height);

      const bottomLeftGlow = ctx.createRadialGradient(
        width * 0.2,
        height * 0.88,
        10,
        width * 0.2,
        height * 0.88,
        Math.max(width, height) * 0.36,
      );
      bottomLeftGlow.addColorStop(0, "rgba(220, 38, 38, 0.08)");
      bottomLeftGlow.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = bottomLeftGlow;
      ctx.fillRect(0, 0, width, height);

      if (!reducedMotion) {
        // Decay BPM surge smoothly and only update React state on integer change
        if (bpmBoostRef.current > 0.005) {
          bpmBoostRef.current *= Math.pow(0.975, dtRatio);
        } else if (bpmBoostRef.current !== 0) {
          bpmBoostRef.current = 0;
        }
        const targetDelta = Math.round(18 * bpmBoostRef.current);
        if (targetDelta !== lastReportedDeltaRef.current) {
          lastReportedDeltaRef.current = targetDelta;
          setBpmDelta(targetDelta);
        }

        // Advance ECG sweep speed based on live BPM
        const sweepDurationSec =
          4.6 / (1 + bpmBoostRef.current * 0.35 + criticalCount * 0.03);
        ecgProgressRef.current =
          (ecgProgressRef.current + dtRatio / 60 / sweepDurationSec) % 1;

        // Step ripples & apply outward radial force to nearby erythrocytes
        for (let i = ripples.length - 1; i >= 0; i--) {
          const ripple = ripples[i];
          ripple.radius += ripple.speed * dtRatio;
          ripple.opacity *= Math.pow(0.968, dtRatio);

          if (ripple.radius > ripple.maxRadius || ripple.opacity < 0.015) {
            ripples.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.strokeStyle = `rgba(220, 38, 38, ${ripple.opacity})`;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
          ctx.stroke();

          if (ripple.radius > 24) {
            ctx.strokeStyle = `rgba(244, 63, 94, ${ripple.opacity * 0.45})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(ripple.x, ripple.y, ripple.radius - 16, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Update cell positions & interactive forces
        const interactionRadius = 175;
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];

          // Pointer capillary attraction/parting field
          if (pointer.active) {
            const dx = cell.x - pointer.x;
            const dy = cell.y - pointer.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 1 && dist < interactionRadius) {
              const force = (1 - dist / interactionRadius) * 0.32 * dtRatio;
              cell.vx += (dx / dist) * force;
              cell.vy += (dy / dist) * force;
              cell.excitation = Math.min(1, cell.excitation + 0.08 * dtRatio);

              // Subtle vascular filament from cursor to nearby cell
              ctx.save();
              ctx.strokeStyle = `rgba(220, 38, 38, ${(1 - dist / interactionRadius) * 0.16})`;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(pointer.x, pointer.y);
              ctx.lineTo(cell.x, cell.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Shockwave ring impulse
          for (let r = 0; r < ripples.length; r++) {
            const ripple = ripples[r];
            const dx = cell.x - ripple.x;
            const dy = cell.y - ripple.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 1 && Math.abs(dist - ripple.radius) < 34) {
              const impulse = 0.48 * ripple.opacity * dtRatio;
              cell.vx += (dx / dist) * impulse;
              cell.vy += (dy / dist) * impulse;
              cell.excitation = Math.min(1, cell.excitation + 0.22 * dtRatio);
            }
          }

          // Spring relax back toward natural plasma drift
          cell.vx += (cell.baseVx - cell.vx) * 0.035 * dtRatio;
          cell.vy += (cell.baseVy - cell.vy) * 0.035 * dtRatio;
          cell.excitation *= Math.pow(0.94, dtRatio);

          cell.x += cell.vx * dtRatio;
          cell.y += cell.vy * dtRatio;
          cell.tilt += cell.tiltSpeed * dtRatio;
          cell.roll += cell.rollSpeed * dtRatio;

          // Seamless toroidal wrap
          const pad = cell.radius + 16;
          if (cell.x > width + pad) cell.x = -pad;
          if (cell.x < -pad) cell.x = width + pad;
          if (cell.y > height + pad) cell.y = -pad;
          if (cell.y < -pad) cell.y = height + pad;
        }
      }

      // Draw far-to-near depth order (pre-sorted at initialization)
      for (let i = 0; i < cells.length; i++) {
        drawErythrocyte(ctx, cells[i]);
      }

      // Draw bottom synchronized ECG cardiac rhythm ribbon
      drawEcgRibbon(
        ctx,
        width,
        height,
        ecgProgressRef.current,
        bpmBoostRef.current,
        reducedMotion,
      );
    };

    if (reducedMotion) {
      renderFrame(0);
      return () => {
        resizeObserver?.disconnect();
      };
    }

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const elapsedMs = Math.min(48, now - lastTime);
      lastTime = now;
      const dtRatio = elapsedMs / 16.6667;

      if (isVisibleRef.current && document.visibilityState === "visible") {
        renderFrame(dtRatio);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [containerRef, criticalCount, reducedMotion]);

  const handleTriggerButtonPulse = () => {
    const { width, height } = sizeRef.current;
    spawnPulse(width * 0.72, height * 0.52, 1.15);
  };

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
        {/* High-contrast protective radial veil keeping hero typography razor-sharp */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_26%_46%,rgba(255,255,255,0.92)_0%,rgba(255,255,255,0.72)_46%,rgba(255,255,255,0.16)_100%)]" />
      </div>

      {/* Subtle interactive telemetry pulse trigger */}
      {!reducedMotion && (
        <button
          type="button"
          onClick={handleTriggerButtonPulse}
          aria-label={`Send live heartbeat pulse (${liveBpm} beats per minute)`}
          className="hidden sm:inline-flex items-center gap-2 absolute bottom-4 right-4 sm:right-6 z-20 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-red-200/80 shadow-xs text-[11px] font-medium text-zinc-800 hover:border-red-300 hover:bg-red-50/90 hover:text-red-800 active:scale-95 transition-all cursor-pointer"
        >
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
          </span>
          <Activity className="w-3.5 h-3.5 text-red-600" strokeWidth={2} />
          <span className="font-mono-num font-semibold text-red-700">
            {liveBpm} BPM
          </span>
          <span className="text-zinc-500 border-l border-zinc-200 pl-2">
            Tap to pulse
          </span>
        </button>
      )}
    </>
  );
};
