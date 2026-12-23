"use client";

import {
  ArrowDown,
  ArrowUp,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

/* ------------------------------------------------------------------ */
/*  Logical World & Physics Constants (frame-rate independent)        */
/* ------------------------------------------------------------------ */

const WORLD_H = 360;
const GROUND_Y = 304;
const BASE_SPEED = 370; // logical px / sec
const MAX_SPEED = 840; // logical px / sec
const SPEED_RAMP_PER_SEC = 7.5; // steady, exciting acceleration
const GRAVITY = 2150; // px / s^2
const FAST_FALL_GRAVITY = 4800; // px / s^2 when holding down mid-air
const JUMP_VEL = -730; // initial jump impulse (px / s)
const JUMP_CUT_MULTIPLIER = 0.52; // variable jump height on early release
const JUMP_BUFFER_SEC = 0.12; // buffer early jump taps right before landing

const DINO_W = 40;
const DINO_H = 44;
const DINO_DUCK_W = 52;
const DINO_DUCK_H = 26;

const HIGH_SCORE_KEY = "dinorunner_highscore";

const highScoreListeners = new Set<() => void>();

function subscribeHighScore(listener: () => void) {
  highScoreListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    highScoreListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getHighScoreSnapshot(): number {
  if (typeof window === "undefined") return 0;
  return Number(localStorage.getItem(HIGH_SCORE_KEY) || "0") || 0;
}

function getHighScoreServerSnapshot(): number {
  return 0;
}

function saveHighScore(score: number) {
  if (typeof window === "undefined") return;
  localStorage.setItem(HIGH_SCORE_KEY, String(score));
  highScoreListeners.forEach((listener) => listener());
}

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

type GamePhase = "idle" | "playing" | "over";

type ObstacleKind =
  | "cactus-sm"
  | "cactus-tall"
  | "cactus-double"
  | "cactus-triple"
  | "boulder"
  | "gull";

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number; // top Y in world coords
  w: number;
  h: number;
  wingPhase: number;
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface GroundPebble {
  x: number;
  yOffset: number;
  w: number;
  h: number;
  shade: string;
}

interface FloatingBanner {
  text: string;
  life: number;
  maxLife: number;
}

/* ------------------------------------------------------------------ */
/*  Color Interpolation Helpers (Day -> Golden Sunset -> Ocean Night) */
/* ------------------------------------------------------------------ */

interface SkyTheme {
  top: [number, number, number];
  mid: [number, number, number];
  horizon: [number, number, number];
  hillFar: [number, number, number];
  hillNear: [number, number, number];
  sunColor: [number, number, number];
  sunGlow: [number, number, number];
  starAlpha: number;
}

const SKY_THEMES: SkyTheme[] = [
  // Bright Summer Ocean Day
  {
    top: [72, 202, 228], // #48cae4
    mid: [173, 232, 244], // #ade8f4
    horizon: [253, 245, 230], // #fdf5e6
    hillFar: [0, 150, 199], // #0096c7
    hillNear: [0, 119, 182], // #0077b6
    sunColor: [255, 213, 0], // #ffd500
    sunGlow: [255, 183, 3], // #ffb703
    starAlpha: 0,
  },
  // Golden Hour Sunset
  {
    top: [2, 62, 138], // #023e8a
    mid: [240, 165, 0], // #f0a500
    horizon: [255, 208, 138],
    hillFar: [28, 61, 90], // #1c3d5a
    hillNear: [2, 48, 71], // #023047
    sunColor: [251, 133, 0], // #fb8500
    sunGlow: [255, 183, 3],
    starAlpha: 0.25,
  },
  // Ocean Twilight
  {
    top: [3, 4, 94], // #03045e
    mid: [2, 62, 138], // #023e8a
    horizon: [0, 119, 182], // #0077b6
    hillFar: [2, 48, 71],
    hillNear: [1, 30, 52],
    sunColor: [253, 245, 230],
    sunGlow: [144, 224, 239],
    starAlpha: 0.9,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

function getSkyColors(score: number) {
  // Smoothly cycle themes every 450 points
  const cyclePos = (score / 450) % SKY_THEMES.length;
  const idx = Math.floor(cyclePos);
  const nextIdx = (idx + 1) % SKY_THEMES.length;
  const rawT = cyclePos - idx;
  // Hold each theme steady for the first 70% of its segment, then transition smoothly
  const t = rawT < 0.7 ? 0 : (rawT - 0.7) / 0.3;
  const from = SKY_THEMES[idx];
  const to = SKY_THEMES[nextIdx];

  return {
    top: lerpRgb(from.top, to.top, t),
    mid: lerpRgb(from.mid, to.mid, t),
    horizon: lerpRgb(from.horizon, to.horizon, t),
    hillFar: lerpRgb(from.hillFar, to.hillFar, t),
    hillNear: lerpRgb(from.hillNear, to.hillNear, t),
    sunColor: lerpRgb(from.sunColor, to.sunColor, t),
    sunGlow: lerpRgb(from.sunGlow, to.sunGlow, t),
    starAlpha: lerp(from.starAlpha, to.starAlpha, t),
  };
}

/* ------------------------------------------------------------------ */
/*  Optional Retro Web Audio Effects                                  */
/* ------------------------------------------------------------------ */

function playTone(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  type: "jump" | "milestone" | "hit",
) {
  if (muted || typeof window === "undefined") return;
  try {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "jump") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.085);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === "milestone") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

/* ------------------------------------------------------------------ */
/*  Drawing Helpers                                                   */
/* ------------------------------------------------------------------ */

const STAR_POSITIONS = [
  { rx: 0.09, ry: 0.14, r: 1.6 },
  { rx: 0.18, ry: 0.26, r: 1.2 },
  { rx: 0.27, ry: 0.11, r: 1.9 },
  { rx: 0.39, ry: 0.22, r: 1.3 },
  { rx: 0.48, ry: 0.09, r: 1.5 },
  { rx: 0.59, ry: 0.19, r: 1.7 },
  { rx: 0.68, ry: 0.12, r: 1.2 },
  { rx: 0.77, ry: 0.27, r: 1.6 },
  { rx: 0.88, ry: 0.15, r: 1.8 },
  { rx: 0.94, ry: 0.25, r: 1.3 },
];

function drawSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  distance: number,
  score: number,
  clouds: Cloud[],
  pebbles: GroundPebble[],
  elapsed: number,
) {
  const sky = getSkyColors(score);

  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.62, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, worldW, GROUND_Y);

  // Subtle twinkling stars at sunset / twilight
  if (sky.starAlpha > 0.02) {
    for (let i = 0; i < STAR_POSITIONS.length; i++) {
      const s = STAR_POSITIONS[i];
      const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 3 + i * 1.7);
      ctx.fillStyle = `rgba(255, 255, 255, ${(sky.starAlpha * twinkle).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.rx * worldW, s.ry * GROUND_Y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Glowing pulsing sun (echoes the navbar pulsing sun)
  const sunX = Math.max(worldW - 110, worldW * 0.82);
  const sunY = 74;
  const sunPulse = 1 + Math.sin(elapsed * 2.2) * 0.06;
  const glowGrad = ctx.createRadialGradient(
    sunX,
    sunY,
    12,
    sunX,
    sunY,
    56 * sunPulse,
  );
  glowGrad.addColorStop(0, sky.sunGlow);
  glowGrad.addColorStop(1, "rgba(255, 183, 3, 0)");
  ctx.fillStyle = glowGrad;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 56 * sunPulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = sky.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds
  for (const c of clouds) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.scale, c.scale);
    ctx.fillStyle =
      sky.starAlpha > 0.5
        ? "rgba(173, 232, 244, 0.22)"
        : "rgba(255, 255, 255, 0.78)";
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.arc(16, -5, 18, 0, Math.PI * 2);
    ctx.arc(34, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Far parallax coastal hills
  ctx.fillStyle = sky.hillFar;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  const farOffset = (distance * 0.08) % 320;
  for (let x = -320; x <= worldW + 320; x += 160) {
    const px = x - farOffset;
    ctx.quadraticCurveTo(px + 80, GROUND_Y - 76, px + 160, GROUND_Y - 12);
  }
  ctx.lineTo(worldW, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Near parallax ocean-wave dunes
  ctx.fillStyle = sky.hillNear;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  const nearOffset = (distance * 0.18) % 240;
  for (let x = -240; x <= worldW + 240; x += 120) {
    const px = x - nearOffset;
    ctx.quadraticCurveTo(px + 60, GROUND_Y - 40, px + 120, GROUND_Y - 4);
  }
  ctx.lineTo(worldW, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Beach sand ground
  const sandGrad = ctx.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
  sandGrad.addColorStop(0, "#f2d0a9");
  sandGrad.addColorStop(1, "#e1bc6d");
  ctx.fillStyle = sandGrad;
  ctx.fillRect(0, GROUND_Y, worldW, WORLD_H - GROUND_Y);

  // Crisp ocean-blue shoreline trim
  ctx.fillStyle = "#0077b6";
  ctx.fillRect(0, GROUND_Y, worldW, 4);
  ctx.fillStyle = "#90e0ef";
  ctx.fillRect(0, GROUND_Y + 4, worldW, 2);

  // Scrolling beach pebbles / sand texture
  for (const p of pebbles) {
    ctx.fillStyle = p.shade;
    ctx.beginPath();
    ctx.roundRect(p.x, GROUND_Y + p.yOffset, p.w, p.h, 2);
    ctx.fill();
  }
}

function drawDino(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isDucking: boolean,
  isJumping: boolean,
  isDead: boolean,
  runCycle: number,
) {
  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow (only scaled when near ground)
  const heightAboveGround = Math.max(
    0,
    GROUND_Y - (y + (isDucking ? DINO_DUCK_H : DINO_H)),
  );
  const shadowScale = Math.max(0.28, 1 - heightAboveGround / 180);
  ctx.fillStyle = "rgba(3, 4, 94, 0.18)";
  ctx.beginPath();
  ctx.ellipse(
    isDucking ? DINO_DUCK_W / 2 : DINO_W / 2,
    (isDucking ? DINO_DUCK_H : DINO_H) + heightAboveGround + 2,
    (isDucking ? 24 : 18) * shadowScale,
    4 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  const legSwing = isJumping ? 0 : Math.sin(runCycle * 18) * 5;

  if (isDucking) {
    // Tail
    ctx.fillStyle = "#fb8500";
    ctx.strokeStyle = "#03045e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, 10);
    ctx.lineTo(-10, 14);
    ctx.lineTo(4, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sleek crouched body + head
    ctx.fillStyle = "#fb8500";
    ctx.beginPath();
    ctx.roundRect(2, 3, DINO_DUCK_W - 4, 18, 7);
    ctx.fill();
    ctx.stroke();

    // Golden back spikes
    ctx.fillStyle = "#ffd500";
    for (let sx = 10; sx <= 28; sx += 9) {
      ctx.beginPath();
      ctx.moveTo(sx, 3);
      ctx.lineTo(sx + 3.5, -2);
      ctx.lineTo(sx + 7, 3);
      ctx.closePath();
      ctx.fill();
    }

    // Belly highlight
    ctx.fillStyle = "#ffd500";
    ctx.beginPath();
    ctx.roundRect(10, 14, 24, 5, 3);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(DINO_DUCK_W - 11, 9, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#03045e";
    ctx.beginPath();
    ctx.arc(DINO_DUCK_W - 9.8, 9, 2, 0, Math.PI * 2);
    ctx.fill();

    // Pumping legs
    ctx.fillStyle = "#e06800";
    ctx.fillRect(12 + legSwing * 0.6, 20, 6, 7);
    ctx.fillRect(28 - legSwing * 0.6, 20, 6, 7);
  } else {
    // Tail
    ctx.fillStyle = "#fb8500";
    ctx.strokeStyle = "#03045e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(6, 20);
    ctx.lineTo(-8, 16);
    ctx.lineTo(6, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Legs (behind body)
    ctx.fillStyle = "#e06800";
    ctx.strokeStyle = "#03045e";
    ctx.lineWidth = 2;
    const leftLegH = 11 + Math.max(0, legSwing);
    const rightLegH = 11 + Math.max(0, -legSwing);
    ctx.beginPath();
    ctx.roundRect(9, 32, 7, leftLegH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(22, 32, 7, rightLegH, 3);
    ctx.fill();
    ctx.stroke();

    // Torso
    ctx.fillStyle = "#fb8500";
    ctx.beginPath();
    ctx.roundRect(4, 15, 28, 21, 7);
    ctx.fill();
    ctx.stroke();

    // Golden belly accent
    ctx.fillStyle = "#ffd500";
    ctx.beginPath();
    ctx.roundRect(18, 21, 11, 12, 4);
    ctx.fill();

    // Little arm
    ctx.fillStyle = "#fb8500";
    ctx.beginPath();
    ctx.roundRect(28, 22, 8, 4.5, 2);
    ctx.fill();
    ctx.stroke();

    // Back spikes (yellow pops against ocean sky)
    ctx.fillStyle = "#ffd500";
    ctx.beginPath();
    ctx.moveTo(4, 18);
    ctx.lineTo(-1, 21);
    ctx.lineTo(4, 24);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.lineTo(6, 1);
    ctx.lineTo(15, 4);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = "#fb8500";
    ctx.beginPath();
    ctx.roundRect(12, 1, 28, 19, 6);
    ctx.fill();
    ctx.stroke();

    // Snout smile line
    ctx.strokeStyle = "#03045e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(31, 14);
    ctx.lineTo(39, 13.5);
    ctx.stroke();

    // Eye
    if (isDead) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(27, 6);
      ctx.lineTo(33, 12);
      ctx.moveTo(33, 6);
      ctx.lineTo(27, 12);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(30, 8.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#03045e";
      ctx.beginPath();
      ctx.arc(31.2, 8.5, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCactusStem(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
) {
  const topY = bottomY - h;

  // Main body
  ctx.fillStyle = "#023047";
  ctx.strokeStyle = "#03045e";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x, topY, w, h, [w / 2, w / 2, 2, 2]);
  ctx.fill();
  ctx.stroke();

  // Crisp ocean-teal highlight stripe
  ctx.fillStyle = "#219ebc";
  ctx.fillRect(x + 3, topY + 5, 3, Math.max(6, h - 10));

  // Left arm
  if (h >= 34) {
    const armY = topY + h * 0.34;
    ctx.fillStyle = "#023047";
    ctx.beginPath();
    ctx.roundRect(x - 8, armY, 10, 6, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - 8, armY - 11, 6, 15, 3);
    ctx.fill();
  }

  // Right arm
  if (h >= 30) {
    const armY = topY + h * 0.46;
    ctx.fillStyle = "#023047";
    ctx.beginPath();
    ctx.roundRect(x + w - 2, armY, 10, 6, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + w + 2, armY - 12, 6, 16, 3);
    ctx.fill();
  }
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle) {
  if (o.kind === "cactus-sm" || o.kind === "cactus-tall") {
    drawCactusStem(ctx, o.x + 6, GROUND_Y, o.w - 12, o.h);
    return;
  }

  if (o.kind === "cactus-double") {
    drawCactusStem(ctx, o.x + 4, GROUND_Y, 14, o.h);
    drawCactusStem(ctx, o.x + 24, GROUND_Y, 13, Math.round(o.h * 0.78));
    return;
  }

  if (o.kind === "cactus-triple") {
    drawCactusStem(ctx, o.x + 4, GROUND_Y, 12, Math.round(o.h * 0.72));
    drawCactusStem(ctx, o.x + 21, GROUND_Y, 15, o.h);
    drawCactusStem(ctx, o.x + 41, GROUND_Y, 12, Math.round(o.h * 0.82));
    return;
  }

  if (o.kind === "boulder") {
    // Low wide coastal rock
    ctx.fillStyle = "#1c3d5a";
    ctx.strokeStyle = "#03045e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(o.x, GROUND_Y);
    ctx.quadraticCurveTo(o.x + 6, o.y + 4, o.x + o.w * 0.35, o.y);
    ctx.quadraticCurveTo(o.x + o.w * 0.72, o.y - 2, o.x + o.w, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunlit facet
    ctx.fillStyle = "#48cae4";
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(o.x + o.w * 0.22, GROUND_Y - 4);
    ctx.lineTo(o.x + o.w * 0.38, o.y + 5);
    ctx.lineTo(o.x + o.w * 0.62, GROUND_Y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }

  // Flying coastal seagull / pterodactyl obstacle
  const flap = Math.sin(o.wingPhase) * 10;
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;

  ctx.save();
  // Wings
  ctx.strokeStyle = "#03045e";
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(cx - 4, cy);
  ctx.quadraticCurveTo(cx + 2, cy - 16 + flap, cx + 18, cy - 10 + flap * 1.2);
  ctx.quadraticCurveTo(cx + 6, cy - 2, cx - 4, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Body
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wingtip accent
  ctx.fillStyle = "#0077b6";
  ctx.beginPath();
  ctx.ellipse(cx + 5, cy + 2, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Beak (pointing left toward player)
  ctx.fillStyle = "#fb8500";
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 1);
  ctx.lineTo(cx - 24, cy + 4);
  ctx.lineTo(cx - 15, cy + 6);
  ctx.closePath();
  ctx.fill();

  // Eye
  ctx.fillStyle = "#03045e";
  ctx.beginPath();
  ctx.arc(cx - 9, cy, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Obstacle Factory with Organic, Fair Random Spacing                */
/* ------------------------------------------------------------------ */

function createObstacle(worldW: number, score: number): Obstacle {
  const roll = Math.random();
  let kind: ObstacleKind = "cactus-sm";

  if (score >= 120 && roll < 0.22) {
    kind = "gull";
  } else if (score >= 220 && roll < 0.36) {
    kind = "cactus-triple";
  } else if (score >= 70 && roll < 0.56) {
    kind = "cactus-double";
  } else if (roll < 0.72) {
    kind = "boulder";
  } else if (roll < 0.87) {
    kind = "cactus-tall";
  } else {
    kind = "cactus-sm";
  }

  const spawnX = worldW + 30;

  switch (kind) {
    case "cactus-sm": {
      const h = 34 + Math.random() * 10;
      return { kind, x: spawnX, y: GROUND_Y - h, w: 26, h, wingPhase: 0 };
    }
    case "cactus-tall": {
      const h = 48 + Math.random() * 12;
      return { kind, x: spawnX, y: GROUND_Y - h, w: 28, h, wingPhase: 0 };
    }
    case "cactus-double": {
      const h = 42 + Math.random() * 10;
      return { kind, x: spawnX, y: GROUND_Y - h, w: 42, h, wingPhase: 0 };
    }
    case "cactus-triple": {
      const h = 46 + Math.random() * 8;
      return { kind, x: spawnX, y: GROUND_Y - h, w: 58, h, wingPhase: 0 };
    }
    case "boulder": {
      const h = 26 + Math.random() * 8;
      const w = 44 + Math.random() * 14;
      return { kind, x: spawnX, y: GROUND_Y - h, w, h, wingPhase: 0 };
    }
    case "gull": {
      // Two fair flight heights: mid-air (duck under or high-jump) or low-skim (jump over)
      const isDuckHeight = Math.random() < 0.65;
      const y = isDuckHeight ? GROUND_Y - 56 : GROUND_Y - 34;
      return {
        kind,
        x: spawnX,
        y,
        w: 42,
        h: 24,
        wingPhase: Math.random() * Math.PI * 2,
      };
    }
  }
}

function computeNextGap(speed: number, prevObstacle: Obstacle): number {
  // Air time for a full jump is roughly ~0.68s. Minimum safe landing gap scales with speed.
  const minSafeGap = Math.max(200, speed * 0.52) + prevObstacle.w * 0.5;

  // Varied cadence: quick rhythm hops, normal spacing, and occasional scenic breathers
  const patternRoll = Math.random();
  if (patternRoll < 0.28) {
    // Snappy quick rhythm (tight but 100% fair)
    return minSafeGap + Math.random() * (speed * 0.22);
  }
  if (patternRoll < 0.78) {
    // Classic varied mid-range
    return minSafeGap + speed * (0.25 + Math.random() * 0.45);
  }
  // Longer breather before the next challenge
  return minSafeGap + speed * (0.72 + Math.random() * 0.52);
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                    */
/* ------------------------------------------------------------------ */

export default function DinoRunner() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [phase, setPhase] = useState<GamePhase>("idle");
  const [score, setScore] = useState(0);
  const highScore = useSyncExternalStore(
    subscribeHighScore,
    getHighScoreSnapshot,
    getHighScoreServerSnapshot,
  );
  const [isNewBest, setIsNewBest] = useState(false);
  const [speedMult, setSpeedMult] = useState(1.0);
  const [muted, setMuted] = useState(false);

  const phaseRef = useRef<GamePhase>("idle");
  const mutedRef = useRef(false);
  const highScoreRef = useRef(highScore);

  // Mutable simulation state held in a single ref for 60/120fps smooth RAF loop
  const simRef = useRef({
    worldW: 860,
    playerY: GROUND_Y - DINO_H,
    velocity: 0,
    isJumping: false,
    isDucking: false,
    jumpHeld: false,
    jumpBuffer: 0,
    speed: BASE_SPEED,
    distance: 0,
    elapsed: 0,
    score: 0,
    lastMilestone: 0,
    shakeTime: 0,
    nextGap: 320,
    obstacles: [] as Obstacle[],
    particles: [] as Particle[],
    clouds: [] as Cloud[],
    pebbles: [] as GroundPebble[],
    banner: null as FloatingBanner | null,
  });

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  const seedScenery = useCallback((worldW: number) => {
    const sim = simRef.current;
    sim.clouds = Array.from({ length: 5 }, (_, i) => ({
      x: (worldW / 5) * i + Math.random() * 90,
      y: 44 + Math.random() * 88,
      scale: 0.72 + Math.random() * 0.55,
      speed: 14 + Math.random() * 16,
    }));
    const shades = ["#d8ae67", "#c99a54", "#fdf5e6", "#b88a4a"];
    sim.pebbles = Array.from({ length: 24 }, (_, i) => ({
      x: (worldW / 24) * i + Math.random() * 25,
      yOffset: 12 + Math.random() * (WORLD_H - GROUND_Y - 18),
      w: 5 + Math.random() * 14,
      h: 2 + Math.random() * 2.5,
      shade: shades[i % shades.length],
    }));
  }, []);

  const spawnDust = useCallback((x: number, count: number) => {
    const sim = simRef.current;
    for (let i = 0; i < count; i++) {
      sim.particles.push({
        x: x + Math.random() * 16,
        y: GROUND_Y - 2,
        vx: -60 - Math.random() * 110,
        vy: -35 - Math.random() * 95,
        size: 3 + Math.random() * 4,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        color: Math.random() < 0.5 ? "#fdf5e6" : "#eec88f",
      });
    }
  }, []);

  const startRun = useCallback(() => {
    const sim = simRef.current;
    sim.playerY = GROUND_Y - DINO_H;
    sim.velocity = 0;
    sim.isJumping = false;
    sim.isDucking = false;
    sim.jumpHeld = false;
    sim.jumpBuffer = 0;
    sim.speed = BASE_SPEED;
    sim.distance = 0;
    sim.score = 0;
    sim.lastMilestone = 0;
    sim.shakeTime = 0;
    sim.obstacles = [];
    sim.particles = [];
    sim.banner = null;
    sim.nextGap = 240 + Math.random() * 120;

    phaseRef.current = "playing";
    setPhase("playing");
    setScore(0);
    setSpeedMult(1.0);
    setIsNewBest(false);
  }, []);

  const triggerJumpPress = useCallback(() => {
    const sim = simRef.current;
    if (phaseRef.current === "idle" || phaseRef.current === "over") {
      startRun();
      return;
    }

    sim.jumpHeld = true;
    if (!sim.isJumping) {
      sim.velocity = JUMP_VEL;
      sim.isJumping = true;
      sim.isDucking = false;
      sim.jumpBuffer = 0;
      const playerX = Math.min(110, Math.max(54, sim.worldW * 0.14));
      spawnDust(playerX + 8, 7);
      playTone(audioCtxRef, mutedRef.current, "jump");
    } else {
      // Buffer jump right before landing so fast taps feel super crisp
      sim.jumpBuffer = JUMP_BUFFER_SEC;
    }
  }, [spawnDust, startRun]);

  const triggerJumpRelease = useCallback(() => {
    const sim = simRef.current;
    sim.jumpHeld = false;
    // Variable jump height: releasing early softens upward ascent
    if (sim.isJumping && sim.velocity < -260) {
      sim.velocity *= JUMP_CUT_MULTIPLIER;
    }
  }, []);

  const setDuckState = useCallback((ducking: boolean) => {
    const sim = simRef.current;
    if (phaseRef.current !== "playing") return;
    sim.isDucking = ducking;
  }, []);

  /* ---- Responsive HiDPI Canvas Sizing ---- */
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);

      const logicalW = Math.max(
        380,
        Math.round((rect.width / rect.height) * WORLD_H),
      );
      simRef.current.worldW = logicalW;

      if (simRef.current.clouds.length === 0) {
        seedScenery(logicalW);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [seedScenery]);

  /* ---- Keyboard Controls (single clean subscription) ---- */
  useEffect(() => {
    const isJumpKey = (e: KeyboardEvent) =>
      e.code === "Space" ||
      e.key === " " ||
      e.key === "Spacebar" ||
      e.code === "ArrowUp" ||
      e.key === "ArrowUp" ||
      e.key === "w" ||
      e.key === "W";

    const isDuckKey = (e: KeyboardEvent) =>
      e.code === "ArrowDown" ||
      e.key === "ArrowDown" ||
      e.key === "s" ||
      e.key === "S";

    const onKeyDown = (e: KeyboardEvent) => {
      if (isJumpKey(e)) {
        e.preventDefault();
        if (!e.repeat) {
          triggerJumpPress();
        }
      } else if (isDuckKey(e)) {
        e.preventDefault();
        setDuckState(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isJumpKey(e)) {
        triggerJumpRelease();
      } else if (isDuckKey(e)) {
        setDuckState(false);
      }
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [setDuckState, triggerJumpPress, triggerJumpRelease]);

  /* ---- Main Frame-Rate-Independent Game & Render Loop ---- */
  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const sim = simRef.current;
      const worldW = sim.worldW;
      const playerX = Math.min(110, Math.max(54, worldW * 0.14));
      sim.elapsed += dt;

      // Always drift clouds gently even while idle
      const cloudMult = phaseRef.current === "playing" ? 1 : 0.45;
      for (const c of sim.clouds) {
        c.x -= c.speed * cloudMult * dt;
        if (c.x < -70) {
          c.x = worldW + 60 + Math.random() * 80;
          c.y = 40 + Math.random() * 92;
        }
      }

      if (sim.shakeTime > 0) {
        sim.shakeTime = Math.max(0, sim.shakeTime - dt);
      }

      if (phaseRef.current === "playing") {
        // Accelerate noticeably over time
        sim.speed = Math.min(MAX_SPEED, sim.speed + SPEED_RAMP_PER_SEC * dt);
        sim.distance += sim.speed * dt;
        sim.score = Math.floor(sim.distance / 28);

        // Milestone celebration every 100 points
        const currentMilestone = Math.floor(sim.score / 100) * 100;
        if (currentMilestone >= 100 && currentMilestone > sim.lastMilestone) {
          sim.lastMilestone = currentMilestone;
          sim.banner = {
            text: `${currentMilestone} PTS!`,
            life: 1.2,
            maxLife: 1.2,
          };
          playTone(audioCtxRef, mutedRef.current, "milestone");
        }

        if (sim.banner) {
          sim.banner.life -= dt;
          if (sim.banner.life <= 0) sim.banner = null;
        }

        // Scroll ground pebbles
        for (const p of sim.pebbles) {
          p.x -= sim.speed * dt;
          if (p.x + p.w < 0) {
            p.x = worldW + Math.random() * 40;
          }
        }

        // Jump buffer countdown
        if (sim.jumpBuffer > 0) {
          sim.jumpBuffer = Math.max(0, sim.jumpBuffer - dt);
        }

        // Player vertical physics
        const activeGravity =
          sim.isJumping && sim.isDucking ? FAST_FALL_GRAVITY : GRAVITY;
        sim.velocity += activeGravity * dt;
        sim.playerY += sim.velocity * dt;

        const activeH = !sim.isJumping && sim.isDucking ? DINO_DUCK_H : DINO_H;
        const floorY = GROUND_Y - activeH;

        if (sim.playerY >= floorY) {
          const wasAirborne = sim.isJumping;
          sim.playerY = floorY;
          sim.velocity = 0;
          sim.isJumping = false;

          if (wasAirborne) {
            spawnDust(playerX + 12, 5);
          }

          // Execute buffered jump immediately upon landing
          if (sim.jumpBuffer > 0) {
            sim.velocity = JUMP_VEL;
            sim.isJumping = true;
            sim.isDucking = false;
            sim.jumpBuffer = 0;
            spawnDust(playerX + 8, 7);
            playTone(audioCtxRef, mutedRef.current, "jump");
          }
        }

        // Spawn obstacles with organic, varied spacing
        const rightmost = sim.obstacles[sim.obstacles.length - 1];
        const distFromRight = rightmost
          ? worldW - (rightmost.x + rightmost.w)
          : sim.nextGap + 1;

        if (distFromRight >= sim.nextGap) {
          const nextObs = createObstacle(worldW, sim.score);
          sim.obstacles.push(nextObs);
          sim.nextGap = computeNextGap(sim.speed, nextObs);
        }

        // Update obstacles
        for (let i = sim.obstacles.length - 1; i >= 0; i--) {
          const o = sim.obstacles[i];
          // Flying gulls move slightly faster than ground obstacles for lively feel
          const moveSpeed = o.kind === "gull" ? sim.speed * 1.12 : sim.speed;
          o.x -= moveSpeed * dt;
          if (o.kind === "gull") {
            o.wingPhase += dt * 11;
          }
          if (o.x + o.w < -60) {
            sim.obstacles.splice(i, 1);
          }
        }

        // Update dust particles
        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const pt = sim.particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 320 * dt;
          pt.life -= dt;
          if (pt.life <= 0) sim.particles.splice(i, 1);
        }

        // Forgiving inset hitbox collision check
        const dinoDucking = !sim.isJumping && sim.isDucking;
        const pW = dinoDucking ? DINO_DUCK_W : DINO_W;
        const pH = dinoDucking ? DINO_DUCK_H : DINO_H;
        const pBox = {
          left: playerX + 8,
          right: playerX + pW - 8,
          top: sim.playerY + 6,
          bottom: sim.playerY + pH - 4,
        };

        for (const o of sim.obstacles) {
          const padX = o.kind === "gull" ? 7 : 6;
          const padY = o.kind === "gull" ? 5 : 6;
          const oBox = {
            left: o.x + padX,
            right: o.x + o.w - padX,
            top: o.y + padY,
            bottom: o.y + o.h - 2,
          };

          if (
            pBox.left < oBox.right &&
            pBox.right > oBox.left &&
            pBox.top < oBox.bottom &&
            pBox.bottom > oBox.top
          ) {
            phaseRef.current = "over";
            sim.shakeTime = 0.24;
            playTone(audioCtxRef, mutedRef.current, "hit");
            setScore(sim.score);
            setSpeedMult(Number((sim.speed / BASE_SPEED).toFixed(1)));
            if (sim.score > highScoreRef.current) {
              highScoreRef.current = sim.score;
              saveHighScore(sim.score);
              setIsNewBest(true);
            }
            setPhase("over");
            break;
          }
        }

        // Sync HUD React state smoothly ~15 times/sec instead of every frame
        if (now - lastHudSync > 65) {
          lastHudSync = now;
          setScore(sim.score);
          setSpeedMult(Number((sim.speed / BASE_SPEED).toFixed(1)));
        }
      } else {
        // Still fade out lingering particles on game over
        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const pt = sim.particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.life -= dt;
          if (pt.life <= 0) sim.particles.splice(i, 1);
        }
      }

      // ---- Render ----
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const scale = canvas.height / WORLD_H;
          ctx.save();
          ctx.scale(scale, scale);

          // Tiny crash screen shake
          if (sim.shakeTime > 0) {
            const intensity = (sim.shakeTime / 0.24) * 5;
            ctx.translate(
              (Math.random() - 0.5) * intensity * 2,
              (Math.random() - 0.5) * intensity * 2,
            );
          }

          drawSceneBackdrop(
            ctx,
            worldW,
            sim.distance,
            sim.score,
            sim.clouds,
            sim.pebbles,
            sim.elapsed,
          );

          // Sample decorative cactus in idle mode so the scene feels alive
          if (phaseRef.current === "idle") {
            drawObstacle(ctx, {
              kind: "cactus-double",
              x: Math.min(worldW - 95, Math.max(playerX + 185, worldW * 0.68)),
              y: GROUND_Y - 46,
              w: 42,
              h: 46,
              wingPhase: 0,
            });
          } else {
            for (const o of sim.obstacles) {
              drawObstacle(ctx, o);
            }
          }

          // Sand dust particles
          for (const pt of sim.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Dino character
          const dinoDucking = !sim.isJumping && sim.isDucking;
          const dinoY =
            phaseRef.current === "idle"
              ? GROUND_Y - DINO_H
              : sim.playerY;
          drawDino(
            ctx,
            playerX,
            dinoY,
            dinoDucking,
            sim.isJumping,
            phaseRef.current === "over",
            phaseRef.current === "playing" ? sim.distance / 180 : 0,
          );

          // Milestone toast inside the sky
          if (sim.banner) {
            const alpha = Math.min(1, sim.banner.life / 0.35);
            const rise = (1 - sim.banner.life / sim.banner.maxLife) * 18;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = "800 22px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "#03045e";
            ctx.strokeText(sim.banner.text, worldW / 2, 92 - rise);
            ctx.fillStyle = "#ffd500";
            ctx.fillText(sim.banner.text, worldW / 2, 92 - rise);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [spawnDust]);

  const formattedScore = String(score).padStart(5, "0");
  const formattedBest = String(highScore).padStart(5, "0");

  return (
    <div className="w-full space-y-4">
      {/* Top Arcade HUD Strip */}
      <div className="rounded-2xl bg-med-sand/90 border border-ob-7/70 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 sm:gap-6">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Score
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-ob-1 tabular-nums leading-tight">
              {formattedScore}
            </div>
          </div>

          <div className="h-8 w-px bg-ob-7/70" />

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Trophy size={12} className="text-rsf-orange" />
              Best
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-ob-2 tabular-nums leading-tight">
              {formattedBest}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-ob-9/90 border border-ob-6/50 px-3 py-1 text-xs font-bold text-ob-1 tabular-nums">
            <Zap size={13} className="text-rsf-orange" />
            {speedMult.toFixed(1)}x Speed
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="p-2 rounded-xl bg-white/85 border border-ob-6/40 text-ob-1 hover:bg-ob-9 transition-colors cursor-pointer"
            title={muted ? "Sound Off" : "Sound On"}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </div>

      {/* Main Responsive Game Canvas */}
      <div
        ref={containerRef}
        className="relative w-full h-[320px] sm:h-[380px] lg:h-[440px] rounded-2xl overflow-hidden border-2 border-ob-4/45 shadow-md select-none touch-none bg-[#48cae4]"
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block cursor-pointer"
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.preventDefault();
            triggerJumpPress();
          }}
          onPointerUp={() => triggerJumpRelease()}
          onPointerCancel={() => triggerJumpRelease()}
        />

        {/* Idle Start Overlay */}
        {phase === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 pointer-events-none">
            <div className="pointer-events-auto rounded-2xl bg-med-sand/92 backdrop-blur-sm border-2 border-ob-4/40 px-6 py-5 text-center shadow-lg max-w-sm">
              <h2 className="text-xl sm:text-2xl font-bold text-ob-1 mb-1">
                Ready to Run?
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 mb-4">
                Leap over coastal cacti, dodge low gulls, and ride the sunset as
                the speed ramps up.
              </p>
              <button
                type="button"
                onClick={startRun}
                className="extra-action-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer shadow-sm"
              >
                <Play size={16} />
                Start Running
              </button>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {phase === "over" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-ob-1/20 backdrop-blur-[2px]">
            <div className="rounded-2xl bg-med-sand/95 border-2 border-rsf-orange/60 px-6 py-5 text-center shadow-xl max-w-xs w-full">
              {isNewBest && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rsf-yellow/40 text-ob-1 text-xs font-bold px-3 py-0.5 mb-2">
                  <Trophy size={12} className="text-rsf-orange" />
                  New High Score!
                </span>
              )}
              <h2 className="text-2xl font-extrabold text-rsf-orange mb-1">
                Game Over
              </h2>
              <p className="text-sm font-medium text-slate-700 mb-4 tabular-nums">
                Score <strong className="text-ob-1">{score}</strong> · Best{" "}
                <strong className="text-ob-2">{highScore}</strong>
              </p>
              <button
                type="button"
                onClick={startRun}
                className="extra-action-btn inline-flex items-center justify-center gap-2 w-full px-5 py-2.5 text-sm font-semibold cursor-pointer shadow-sm"
              >
                <RotateCcw size={15} />
                Play Again
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Touch Controls (shown on phones/small tablets) */}
      <div className="grid grid-cols-2 gap-3 sm:hidden">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setDuckState(true);
          }}
          onPointerUp={() => setDuckState(false)}
          onPointerLeave={() => setDuckState(false)}
          onPointerCancel={() => setDuckState(false)}
          className="rounded-xl bg-med-sand/90 active:bg-rsf-orange/25 border-2 border-ob-6/50 py-3.5 text-ob-1 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-xs select-none touch-none"
        >
          <ArrowDown size={18} className="text-ob-2" />
          Duck / Drop
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJumpPress();
          }}
          onPointerUp={() => triggerJumpRelease()}
          onPointerCancel={() => triggerJumpRelease()}
          className="rounded-xl bg-rsf-orange active:bg-[#e06800] text-white font-bold text-sm py-3.5 inline-flex items-center justify-center gap-2 shadow-sm select-none touch-none"
        >
          <ArrowUp size={18} />
          Jump
        </button>
      </div>

      {/* Desktop Controls Legend */}
      <div className="hidden sm:flex items-center justify-between rounded-xl bg-med-sand/75 border border-ob-7/50 px-4 py-2.5 text-xs text-slate-600">
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-ob-1">
            Space
          </kbd>{" "}
          /{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-ob-1">
            ↑
          </kbd>{" "}
          /{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-ob-1">
            W
          </kbd>{" "}
          to jump (hold for higher arc)
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-ob-1">
            ↓
          </kbd>{" "}
          /{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-ob-1">
            S
          </kbd>{" "}
          to duck or fast-fall
        </span>
      </div>
    </div>
  );
}
