import React, { useEffect, useRef } from 'react';
import { gravitySensor } from '../utils/gravitySensor';

interface FireworksCanvasProps {
  /** Increment to spawn a restrained monochrome silver-white spark burst around the bell */
  chimeBurstKey: number;
  /** True during the 00:00:36 celebration finale (6s monochrome willow fireworks) */
  celebrating: boolean;
  /** Toggle cinema-grade monochrome snowfall */
  snowEnabled: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  drag: number;
  gravity: number;
  twinklePhase: number;
  prevX: number;
  prevY: number;
}

type SnowLayer = 'far' | 'mid' | 'bokeh';

interface Snowflake {
  layer: SnowLayer;
  x: number;
  y: number;
  size: number;
  vy: number;
  vxBase: number;
  windFactor: number;
  phase1: number;
  phase2: number;
  freq1: number;
  freq2: number;
  flutterAmp: number;
  baseAlpha: number;
  shimmerPhase: number;
  shimmerSpeed: number;
}

const MONO_SPARK_PALETTE = ['#FFFFFF', '#E5E5EA', '#C7C7CC', '#AEAEB2'];

/** Pre-render soft optical snow sprite onto an offscreen canvas for 60fps feathered rendering */
function createSnowSprite(size: number, kind: SnowLayer): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;

  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);

  if (kind === 'far') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.42, 'rgba(245, 247, 255, 0.45)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  } else if (kind === 'mid') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.68)');
    grad.addColorStop(0.68, 'rgba(240, 244, 250, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  } else {
    // Soft f/1.4 foreground lens bokeh circle
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.46)');
    grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  }

  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export const FireworksCanvas: React.FC<FireworksCanvasProps> = ({
  chimeBurstKey,
  celebrating,
  snowEnabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparksRef = useRef<Spark[]>([]);
  const flakesRef = useRef<Snowflake[]>([]);
  const celebratingRef = useRef(celebrating);
  const snowEnabledRef = useRef(snowEnabled);
  const snowOpacityRef = useRef(snowEnabled ? 1 : 0);
  const lastChimeRef = useRef(0);

  celebratingRef.current = celebrating;
  snowEnabledRef.current = snowEnabled;

  const spawnBurst = (
    x: number,
    y: number,
    count: number,
    speedRange: [number, number],
    willow = false,
  ) => {
    const list = sparksRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const speed = speedRange[0] + Math.random() * (speedRange[1] - speedRange[0]);
      const color = MONO_SPARK_PALETTE[Math.floor(Math.random() * MONO_SPARK_PALETTE.length)];
      list.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 0.85 + Math.random() * 0.15,
        decay: willow ? 0.009 + Math.random() * 0.006 : 0.017 + Math.random() * 0.012,
        size: willow ? 1.25 + Math.random() * 1.1 : 0.95 + Math.random() * 0.95,
        color,
        drag: willow ? 0.966 : 0.952,
        gravity: willow ? 0.044 : 0.028,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }
    if (list.length > 360) {
      list.splice(0, list.length - 360);
    }
  };

  // Spawn refined silver stardust burst from the exact center of the swinging bell
  useEffect(() => {
    if (chimeBurstKey <= 0 || chimeBurstKey === lastChimeRef.current) return;
    lastChimeRef.current = chimeBurstKey;

    const w = window.innerWidth;
    const h = window.innerHeight;
    let bx = w * 0.5;
    let by = h > w ? h * 0.34 : h * 0.24;
    const bellEl = document.querySelector('[data-testid="ceremony-bell"]');
    if (bellEl) {
      const rect = bellEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        bx = rect.left + rect.width / 2;
        by = rect.top + rect.height / 2;
      }
    }

    spawnBurst(bx, by, 30, [1.5, 4.6], false);
    if (chimeBurstKey === 12) {
      spawnBurst(w * 0.28, by, 36, [1.8, 5.2], true);
      spawnBurst(w * 0.72, by, 36, [1.8, 5.2], true);
    }
  }, [chimeBurstKey]);

  // Choreographed 6s monochrome silver-white willow fireworks on completion
  useEffect(() => {
    if (!celebrating) return;

    const timers: number[] = [];
    const launch = (delayMs: number, rx: number, ry: number, count: number) => {
      const id = window.setTimeout(() => {
        if (!celebratingRef.current) return;
        const w = window.innerWidth;
        const h = window.innerHeight;
        spawnBurst(w * rx, h * ry, count, [1.8, 5.6], true);
      }, delayMs);
      timers.push(id);
    };

    launch(0, 0.5, 0.25, 58);
    launch(420, 0.24, 0.3, 46);
    launch(860, 0.76, 0.28, 46);
    launch(1550, 0.42, 0.2, 52);
    launch(2400, 0.68, 0.32, 46);
    launch(3350, 0.3, 0.24, 48);
    launch(4400, 0.54, 0.24, 54);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [celebrating]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites: Record<SnowLayer, HTMLCanvasElement> = {
      far: createSnowSprite(16, 'far'),
      mid: createSnowSprite(32, 'mid'),
      bokeh: createSnowSprite(64, 'bokeh'),
    };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const spawnFlake = (layer: SnowLayer, randomY: boolean): Snowflake => {
      const x = Math.random() * (width + 60) - 30;
      const y = randomY ? Math.random() * height : -24 - Math.random() * 40;

      if (layer === 'far') {
        return {
          layer,
          x,
          y,
          size: 2.8 + Math.random() * 2.6,
          vy: 0.2 + Math.random() * 0.26,
          vxBase: -0.06 + Math.random() * 0.12,
          windFactor: 0.35 + Math.random() * 0.2,
          phase1: Math.random() * Math.PI * 2,
          phase2: Math.random() * Math.PI * 2,
          freq1: 0.005 + Math.random() * 0.007,
          freq2: 0.013 + Math.random() * 0.01,
          flutterAmp: 0.12 + Math.random() * 0.16,
          baseAlpha: 0.14 + Math.random() * 0.22,
          shimmerPhase: Math.random() * Math.PI * 2,
          shimmerSpeed: 0.008 + Math.random() * 0.012,
        };
      }

      if (layer === 'mid') {
        return {
          layer,
          x,
          y,
          size: 5.5 + Math.random() * 5.2,
          vy: 0.48 + Math.random() * 0.52,
          vxBase: -0.08 + Math.random() * 0.16,
          windFactor: 0.72 + Math.random() * 0.35,
          phase1: Math.random() * Math.PI * 2,
          phase2: Math.random() * Math.PI * 2,
          freq1: 0.007 + Math.random() * 0.009,
          freq2: 0.018 + Math.random() * 0.012,
          flutterAmp: 0.24 + Math.random() * 0.32,
          baseAlpha: 0.34 + Math.random() * 0.34,
          shimmerPhase: Math.random() * Math.PI * 2,
          shimmerSpeed: 0.01 + Math.random() * 0.015,
        };
      }

      // Sparse foreground out-of-focus bokeh flakes
      return {
        layer: 'bokeh',
        x,
        y,
        size: 16 + Math.random() * 18,
        vy: 0.95 + Math.random() * 0.75,
        vxBase: 0.05 + Math.random() * 0.18,
        windFactor: 1.25 + Math.random() * 0.45,
        phase1: Math.random() * Math.PI * 2,
        phase2: Math.random() * Math.PI * 2,
        freq1: 0.006 + Math.random() * 0.007,
        freq2: 0.014 + Math.random() * 0.01,
        flutterAmp: 0.38 + Math.random() * 0.42,
        baseAlpha: 0.16 + Math.random() * 0.2,
        shimmerPhase: Math.random() * Math.PI * 2,
        shimmerSpeed: 0.008 + Math.random() * 0.01,
      };
    };

    const initSnow = () => {
      // Scale count gently by viewport area so phones aren't overcrowded and desktops feel lush
      const areaScale = Math.min(1.35, Math.max(0.65, (width * height) / (1024 * 640)));
      const farCount = Math.round(78 * areaScale);
      const midCount = Math.round(44 * areaScale);
      const bokehCount = Math.round(11 * areaScale);

      const flakes: Snowflake[] = [];
      for (let i = 0; i < farCount; i++) flakes.push(spawnFlake('far', true));
      for (let i = 0; i < midCount; i++) flakes.push(spawnFlake('mid', true));
      for (let i = 0; i < bokehCount; i++) flakes.push(spawnFlake('bokeh', true));
      flakesRef.current = flakes;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initSnow();
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let windTime = 0;
    let lastTs = performance.now();
    // Smoothly filtered screen-space gravity vector (default: straight down)
    let smoothGx = 0;
    let smoothGy = 1;
    let smoothMag = 1;

    const render = (now: number) => {
      const dt = Math.min(2.2, Math.max(0.5, (now - lastTs) / 16.667));
      lastTs = now;
      windTime += 0.004 * dt;

      // Low-pass filter device gravity so hand micro-tremors never cause jitter
      const targetG = gravitySensor.getGravity();
      const lerpFactor = 1 - Math.pow(1 - 0.085, dt);
      smoothGx += (targetG.x - smoothGx) * lerpFactor;
      smoothGy += (targetG.y - smoothGy) * lerpFactor;
      smoothMag += (targetG.magnitude - smoothMag) * lerpFactor;

      const gLen = Math.hypot(smoothGx, smoothGy) || 1;
      const gx = smoothGx / gLen;
      const gy = smoothGy / gLen;
      // Perpendicular cross-wind axis so flutter & breeze stay orthogonal to real gravity!
      const perpX = gy;
      const perpY = -gx;

      ctx.clearRect(0, 0, width, height);

      // Smooth fade in/out for SNOW toggle
      const targetSnow = snowEnabledRef.current ? 1 : 0;
      snowOpacityRef.current += (targetSnow - snowOpacityRef.current) * 0.055 * dt;

      if (snowOpacityRef.current > 0.004) {
        // Gentle coherent midnight wind gust field orthogonal to gravity
        const globalWind =
          0.18 +
          0.28 * Math.sin(windTime * 0.65) +
          0.12 * Math.sin(windTime * 1.43 + 1.2);

        const flakes = flakesRef.current;
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.phase1 += f.freq1 * dt;
          f.phase2 += f.freq2 * dt;
          f.shimmerPhase += f.shimmerSpeed * dt;

          const flutter =
            (Math.sin(f.phase1) + 0.45 * Math.cos(f.phase2)) * f.flutterAmp;
          const fallSpeed = f.vy * (0.85 + 0.25 * smoothMag);
          const crossDrift = f.vxBase + globalWind * f.windFactor + flutter;

          f.x += (gx * fallSpeed + perpX * crossDrift) * dt;
          f.y += (gy * fallSpeed + perpY * crossDrift) * dt;

          // Seamless 4-edge wrap so snow enters smoothly from any angle (even upside down!)
          const margin = f.size + 18;
          if (f.y > height + margin) {
            f.y = -margin;
            f.x = Math.random() * (width + 80) - 40;
          } else if (f.y < -margin) {
            f.y = height + margin;
            f.x = Math.random() * (width + 80) - 40;
          }
          if (f.x > width + margin) {
            f.x = -margin;
            f.y = Math.random() * (height + 80) - 40;
          } else if (f.x < -margin) {
            f.x = width + margin;
            f.y = Math.random() * (height + 80) - 40;
          }

          // Soft 4-edge optical fade + natural light catch shimmer
          const edgeFadeY = Math.min(
            1,
            Math.max(0, (f.y + 12) / 68),
            Math.max(0, (height - f.y + 12) / 84),
          );
          const edgeFadeX = Math.min(
            1,
            Math.max(0, (f.x + 12) / 48),
            Math.max(0, (width - f.x + 12) / 48),
          );
          const shimmer = 0.82 + 0.18 * Math.sin(f.shimmerPhase);
          const alpha =
            f.baseAlpha * shimmer * edgeFadeY * edgeFadeX * snowOpacityRef.current;

          if (alpha <= 0.004) continue;
          ctx.globalAlpha = alpha;
          const half = f.size * 0.5;
          ctx.drawImage(sprites[f.layer], f.x - half, f.y - half, f.size, f.size);
        }
      }

      // Active monochrome silver-white firework sparks
      const sparks = sparksRef.current;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        p.twinklePhase += 0.26;

        if (p.alpha <= 0.01) {
          sparks.splice(i, 1);
          continue;
        }

        const twinkle = 0.72 + 0.28 * Math.sin(p.twinklePhase);
        const alpha = Math.max(0, p.alpha * twinkle);

        ctx.strokeStyle = p.color;
        ctx.globalAlpha = alpha * 0.5;
        ctx.lineWidth = p.size * 0.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.prevX, p.prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-10"
      aria-hidden="true"
    />
  );
};
