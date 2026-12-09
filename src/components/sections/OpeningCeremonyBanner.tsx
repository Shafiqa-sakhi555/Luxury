"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, ArrowRight } from "lucide-react";

type Phase = "countdown" | "banner" | "done";

const COUNTDOWN_STEPS = ["5", "4", "3", "2", "1", "Here we go!"];
const CELEBRATION_DURATION_MS = 6500;

function CelebrationCanvas({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    const startTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const w = () => window.innerWidth;
    const h = () => window.innerHeight;

    const palette = [
      "#fbbf24", // gold
      "#f59e0b", // amber
      "#ef4444", // crimson
      "#3b82f6", // royal blue
      "#10b981", // emerald
      "#ec4899", // rose
      "#ffffff", // white
    ];

    interface Confetti {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      rotation: number;
      vRot: number;
      isStreamer: boolean;
      opacity: number;
    }

    interface Balloon {
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      color: string;
      swayOffset: number;
      popAtY: number | null;
      popped: boolean;
    }

    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      color: string;
      life: number;
      maxLife: number;
    }

    const confetti: Confetti[] = [];
    const balloons: Balloon[] = [];
    const sparks: Spark[] = [];

    // Launch confetti & party popper streamers from both sides
    const spawnSideBurst = (fromLeft: boolean, count: number) => {
      for (let i = 0; i < count; i++) {
        const isStreamer = i % 5 === 0;
        const angle = fromLeft
          ? -Math.PI / 4 + (Math.random() - 0.5) * 0.7
          : -Math.PI * 0.75 + (Math.random() - 0.5) * 0.7;
        const speed = 7 + Math.random() * 10;
        confetti.push({
          x: fromLeft ? -10 : w() + 10,
          y: h() * (0.45 + Math.random() * 0.35),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: isStreamer ? 12 + Math.random() * 10 : 5 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.2,
          isStreamer,
          opacity: 1,
        });
      }
    };

    const isMobile = w() < 640;
    spawnSideBurst(true, isMobile ? 38 : 65);
    spawnSideBurst(false, isMobile ? 38 : 65);

    const secondBurstTimer = window.setTimeout(() => {
      spawnSideBurst(true, isMobile ? 25 : 45);
      spawnSideBurst(false, isMobile ? 25 : 45);
    }, 1100);

    // Spawn floating balloons from bottom
    const balloonCount = isMobile ? 10 : 16;
    for (let i = 0; i < balloonCount; i++) {
      const willPop = i % 3 === 0;
      balloons.push({
        x: (w() / (balloonCount + 1)) * (i + 1) + (Math.random() - 0.5) * 40,
        y: h() + 40 + Math.random() * 220,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -(1.8 + Math.random() * 1.4),
        radius: isMobile ? 18 + Math.random() * 8 : 22 + Math.random() * 10,
        color: palette[i % (palette.length - 1)],
        swayOffset: Math.random() * Math.PI * 2,
        popAtY: willPop ? h() * (0.18 + Math.random() * 0.35) : null,
        popped: false,
      });
    }

    const createPopParticles = (x: number, y: number, color: string) => {
      for (let i = 0; i < 18; i++) {
        const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.2;
        const speed = 2 + Math.random() * 4.5;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 2.5,
          color: i % 3 === 0 ? "#ffffff" : color,
          life: 0,
          maxLife: 32 + Math.random() * 16,
        });
      }
    };

    const render = (now: number) => {
      const elapsed = now - startTime;
      const fadeOut =
        elapsed > CELEBRATION_DURATION_MS - 1200
          ? Math.max(0, 1 - (elapsed - (CELEBRATION_DURATION_MS - 1200)) / 1200)
          : 1;

      ctx.clearRect(0, 0, w(), h());

      // Subtle ambient sparkles
      if (elapsed < CELEBRATION_DURATION_MS - 1500 && Math.random() < 0.35) {
        sparks.push({
          x: Math.random() * w(),
          y: Math.random() * h(),
          vx: (Math.random() - 0.5) * 0.4,
          vy: -0.3 - Math.random() * 0.5,
          radius: 1.5 + Math.random() * 2,
          color: Math.random() > 0.4 ? "#fde047" : "#ffffff",
          life: 0,
          maxLife: 45,
        });
      }

      // Draw & update confetti / streamers
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.18; // gravity
        c.vx *= 0.99;
        c.rotation += c.vRot;

        ctx.save();
        ctx.globalAlpha = c.opacity * fadeOut;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rotation);
        ctx.fillStyle = c.color;
        if (c.isStreamer) {
          ctx.fillRect(-c.size / 2, -2, c.size, 4);
        } else {
          ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
        }
        ctx.restore();

        if (c.y > h() + 40) {
          confetti.splice(i, 1);
        }
      }

      // Draw & update balloons
      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        if (b.popped) continue;

        b.y += b.vy;
        b.x += b.vx + Math.sin(elapsed * 0.003 + b.swayOffset) * 0.45;

        if (b.popAtY !== null && b.y <= b.popAtY) {
          b.popped = true;
          createPopParticles(b.x, b.y, b.color);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = 0.88 * fadeOut;

        // Balloon string
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + b.radius * 1.15);
        ctx.quadraticCurveTo(
          b.x + Math.sin(elapsed * 0.005 + b.swayOffset) * 6,
          b.y + b.radius * 1.6,
          b.x,
          b.y + b.radius * 2.1
        );
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Balloon body
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.radius * 0.88, b.radius * 1.12, 0, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.fill();

        // Glossy highlight
        ctx.beginPath();
        ctx.ellipse(
          b.x - b.radius * 0.28,
          b.y - b.radius * 0.35,
          b.radius * 0.18,
          b.radius * 0.32,
          -0.4,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fill();

        ctx.restore();
      }

      // Draw & update sparks (pop particles + sparkles)
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life += 1;
        const alpha = Math.max(0, 1 - s.life / s.maxLife) * fadeOut;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.restore();

        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
        }
      }

      if (elapsed < CELEBRATION_DURATION_MS) {
        animationFrameId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w(), h());
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      clearTimeout(secondBurstTimer);
      window.removeEventListener("resize", resize);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[110]"
    />
  );
}

export function OpeningCeremonyBanner() {
  const [phase, setPhase] = useState<Phase>("countdown");
  const [stepIndex, setStepIndex] = useState(0);

  // Preload the banner image immediately during the countdown
  useEffect(() => {
    const img = new window.Image();
    img.src = "/banner.webp";
  }, []);

  useEffect(() => {
    if (phase !== "countdown") return;

    const duration = stepIndex === COUNTDOWN_STEPS.length - 1 ? 1700 : 1500;
    const timer = setTimeout(() => {
      if (stepIndex < COUNTDOWN_STEPS.length - 1) {
        setStepIndex((prev) => prev + 1);
      } else {
        setPhase("banner");
      }
    }, duration);

    return () => clearTimeout(timer);
  }, [phase, stepIndex]);

  const handleDismiss = () => {
    setPhase("done");
  };

  return (
    <AnimatePresence>
      {phase !== "done" && (
        <motion.div
          key="opening-ceremony-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.65, ease: "easeInOut" } }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#060f24] px-4 py-6"
        >
          {/* Ambient radial gold & navy glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(234,179,8,0.18)_0%,rgba(10,25,60,0.65)_48%,rgba(4,10,24,0.98)_100%)]"
          />

          {/* Celebration effects when banner appears */}
          {phase === "banner" && <CelebrationCanvas active />}

          {/* Skip button */}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Skip opening ceremony"
            className="absolute right-4 top-4 z-[120] inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition hover:bg-white/20 sm:right-6 sm:top-6"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>

          <AnimatePresence mode="wait">
            {phase === "countdown" && (
              <motion.div
                key={`step-${stepIndex}`}
                initial={{ opacity: 0, scale: 0.72, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.18, y: -18 }}
                transition={{ duration: 0.7, ease: [0.25, 1, 0.35, 1] }}
                className="relative z-10 flex flex-col items-center text-center"
              >
                <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Opening Ceremony
                </span>

                <h1
                  className={
                    stepIndex === COUNTDOWN_STEPS.length - 1
                      ? "bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent drop-shadow-[0_4px_24px_rgba(251,191,36,0.35)] sm:text-7xl md:text-8xl"
                      : "bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text text-7xl font-black tracking-tight text-transparent drop-shadow-[0_6px_30px_rgba(251,191,36,0.35)] sm:text-9xl"
                  }
                >
                  {COUNTDOWN_STEPS[stepIndex]}
                </h1>
              </motion.div>
            )}

            {phase === "banner" && (
              <motion.div
                key="ceremony-banner"
                initial={{ opacity: 0, scale: 0.88, y: 24 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -12 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-[105] flex w-full max-w-5xl flex-col items-center"
              >
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.45 }}
                  className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300 shadow-lg backdrop-blur-md"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  Grand Opening Ceremony • Jalals Group
                </motion.div>

                <div className="relative w-full overflow-hidden rounded-2xl border border-amber-400/35 bg-[#081530] shadow-[0_24px_80px_rgba(0,0,0,0.75)] ring-1 ring-white/10">
                  <img
                    src="/banner.webp"
                    alt="PakTurk & Jalal's Home Solutions - GB Tax-Exempt Goods Opening Ceremony"
                    className="h-auto max-h-[72vh] w-full object-contain"
                  />
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4, duration: 0.45 }}
                  className="mt-5 flex items-center gap-4"
                >
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 px-7 py-3 text-sm font-bold text-slate-950 shadow-[0_10px_30px_rgba(251,191,36,0.35)] transition hover:scale-[1.03] hover:brightness-105 active:scale-[0.99]"
                  >
                    <span>Visit Website</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
