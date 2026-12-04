import React, { useEffect, useId, useRef, useState } from "react";
import { Droplet, Heart } from "lucide-react";

/**
 * 1. Liquid Blood Droplet Fill Progress
 * Shows animated crimson liquid wave filling a droplet SVG up to `percentage` (0 - 100).
 */
interface LiquidDropletProgressProps {
  percentage: number;
  size?: number;
  label?: string;
  className?: string;
}

export const LiquidDropletProgress: React.FC<LiquidDropletProgressProps> = ({
  percentage,
  size = 44,
  label,
  className = "",
}) => {
  const clipId = useId();
  const clamped = Math.max(0, Math.min(100, percentage));
  // SVG viewBox height is 64: y=62 is empty (0%), y=6 is full (100%)
  const fillY = 62 - (clamped / 100) * 56;

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <style>{`
        @keyframes bd-liquid-wave {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M32 5 C32 5 11 28.5 11 42.5 C11 54.1 20.4 61 32 61 C43.6 61 53 54.1 53 42.5 C53 28.5 32 5 32 5 Z" />
          </clipPath>
        </defs>

        {/* Droplet Background Track */}
        <path
          d="M32 5 C32 5 11 28.5 11 42.5 C11 54.1 20.4 61 32 61 C43.6 61 53 54.1 53 42.5 C53 28.5 32 5 32 5 Z"
          fill="#fef2f2"
          stroke="#fecaca"
          strokeWidth="2.5"
        />

        {/* Clipped Animated Liquid Wave */}
        <g clipPath={`url(#${clipId})`}>
          <g
            style={{
              transform: `translateY(${fillY}px)`,
              transition: "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <path
              d="M0 4 Q 16 -2, 32 4 T 64 4 T 96 4 T 128 4 V 70 H 0 Z"
              fill="#dc2626"
              style={{
                animation:
                  clamped > 0 && clamped < 100
                    ? "bd-liquid-wave 2.6s linear infinite"
                    : "none",
              }}
            />
            <path
              d="M0 6 Q 16 11, 32 6 T 64 6 T 96 6 T 128 6 V 70 H 0 Z"
              fill="#ef4444"
              opacity="0.55"
              style={{
                animation:
                  clamped > 0 && clamped < 100
                    ? "bd-liquid-wave 3.4s linear infinite reverse"
                    : "none",
              }}
            />
          </g>
        </g>

        {/* Subtle Gloss Highlight */}
        <path
          d="M23 26 C19 32 18 38 19 44"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>

      {label && (
        <span className="font-mono-num text-xs font-medium text-zinc-700">
          {label}
        </span>
      )}
    </div>
  );
};

/**
 * 2. Heartbeat (ECG) Line Animation
 * Smooth crimson pulse line for hero banners or live status headers.
 */
interface HeartbeatEcgLineProps {
  className?: string;
}

export const HeartbeatEcgLine: React.FC<HeartbeatEcgLineProps> = ({
  className = "",
}) => {
  return (
    <div
      className={`overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <style>{`
        @keyframes bd-ecg-sweep {
          0% { stroke-dashoffset: 320; opacity: 0.35; }
          50% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 0.35; }
        }
      `}</style>
      <svg
        viewBox="0 0 260 44"
        className="w-full h-9 overflow-visible"
        fill="none"
      >
        {/* Faint Baseline */}
        <path
          d="M0 24 H68 L78 24 L86 14 L94 34 L104 6 L114 39 L123 20 L132 24 H260"
          stroke="#fee2e2"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Animated Crimson Pulse */}
        <path
          d="M0 24 H68 L78 24 L86 14 L94 34 L104 6 L114 39 L123 20 L132 24 H260"
          stroke="#dc2626"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="110 210"
          style={{
            animation:
              "bd-ecg-sweep 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite",
          }}
        />
      </svg>
    </div>
  );
};

/**
 * 3. 90-Day Recovery Circular Progress Ring
 * Animates smoothly from 0 to current donor recovery percentage.
 */
interface RecoveryCooldownRingProps {
  daysRemaining: number;
  totalCooldownDays?: number;
  size?: number;
  strokeWidth?: number;
}

export const RecoveryCooldownRing: React.FC<RecoveryCooldownRingProps> = ({
  daysRemaining,
  totalCooldownDays = 90,
  size = 112,
  strokeWidth = 9,
}) => {
  const [animatedPct, setAnimatedPct] = useState(0);

  const safeRemaining = Math.max(0, daysRemaining);
  const completedDays = Math.max(0, totalCooldownDays - safeRemaining);
  const targetPct =
    safeRemaining === 0
      ? 100
      : Math.min(99, Math.round((completedDays / totalCooldownDays) * 100));

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setAnimatedPct(targetPct);
    });
    return () => cancelAnimationFrame(raf);
  }, [targetPct]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (animatedPct / 100) * circumference;
  const isReady = safeRemaining === 0;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f4f4f5"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isReady ? "#059669" : "#dc2626"}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition:
              "stroke-dashoffset 950ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        {isReady ? (
          <>
            <span className="font-mono-num text-base font-bold text-emerald-700 leading-none">
              100%
            </span>
            <span className="text-[10px] font-medium text-emerald-600 mt-1">
              Ready now
            </span>
          </>
        ) : (
          <>
            <span className="font-mono-num text-base font-bold text-zinc-900 leading-none">
              {safeRemaining}d
            </span>
            <span className="text-[10px] font-medium text-zinc-500 mt-1">
              remaining
            </span>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * 4. Live Impact Number Count-Up
 * Counts smoothly to `target` once visible and updates whenever `target` resolves or changes.
 */
interface AnimatedCounterProps {
  target: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  target,
  durationMs = 1100,
  suffix = "",
  className = "",
}) => {
  const [displayValue, setDisplayValue] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLSpanElement | null>(null);
  const currentValueRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;

    const startVal = currentValueRef.current;
    if (startVal === target) return;

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (target - startVal) * eased);

      currentValueRef.current = nextVal;
      setDisplayValue(nextVal);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isVisible, target, durationMs]);

  return (
    <span ref={ref} className={`font-mono-num ${className}`}>
      {displayValue.toLocaleString()}
      {suffix}
    </span>
  );
};

/**
 * 5. Blood Pledge Confirmation Floating Hearts & Droplets Burst
 * Increment `triggerKey` whenever a pledge succeeds to play a subtle celebration burst.
 */
interface PledgeCelebrationBurstProps {
  triggerKey: number;
}

const PARTICLES = [
  { id: 1, left: "38%", delay: "0ms", type: "droplet" as const, dx: "-26px" },
  { id: 2, left: "46%", delay: "80ms", type: "heart" as const, dx: "-10px" },
  { id: 3, left: "52%", delay: "40ms", type: "droplet" as const, dx: "12px" },
  { id: 4, left: "58%", delay: "120ms", type: "heart" as const, dx: "28px" },
  { id: 5, left: "42%", delay: "160ms", type: "heart" as const, dx: "-18px" },
  { id: 6, left: "55%", delay: "200ms", type: "droplet" as const, dx: "20px" },
];

export const PledgeCelebrationBurst: React.FC<PledgeCelebrationBurstProps> = ({
  triggerKey,
}) => {
  if (triggerKey <= 0) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-50 overflow-hidden"
    >
      <style>{`
        @keyframes bd-float-celebrate {
          0% {
            opacity: 0;
            transform: translate3d(0, 20px, 0) scale(0.6);
          }
          20% {
            opacity: 0.95;
          }
          100% {
            opacity: 0;
            transform: translate3d(var(--bd-dx, 0px), -190px, 0) scale(1.15);
          }
        }
      `}</style>
      {PARTICLES.map((p) => (
        <span
          key={p.id}
          style={
            {
              left: p.left,
              bottom: "14%",
              "--bd-dx": p.dx,
              animation: `bd-float-celebrate 1350ms cubic-bezier(0.22, 1, 0.36, 1) ${p.delay} forwards`,
            } as React.CSSProperties
          }
          className="fixed text-red-600 drop-shadow-xs"
        >
          {p.type === "droplet" ? (
            <Droplet className="w-5 h-5 fill-current" />
          ) : (
            <Heart className="w-5 h-5 fill-current text-rose-500" />
          )}
        </span>
      ))}
    </div>
  );
};
