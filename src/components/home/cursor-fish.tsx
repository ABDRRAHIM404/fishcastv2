'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './cursor-fish.module.css';

/**
 * Funny cursor play, homepage only: a small school of fish follows the
 * cursor with a lag, keeps a safe distance, flees when the cursor rushes
 * it, and if the cursor gets close enough to "catch" one, the school
 * scatters and vanishes in bubbles. After 5 seconds it swims back in
 * from the nearest edge and follows again.
 *
 * Desktop fine-pointer only, off for reduced motion and touch,
 * pointer-events: none, rAF transform/opacity only.
 */

const FISH_COUNT = 4;
/** School anchor never settles closer than this to the cursor (px). */
const SAFE_DISTANCE = 120;
/** Inside this radius fish actively flee the cursor (px). */
const FLEE_RADIUS = 170;
/** Cursor this close to any fish = catch attempt: scatter + vanish (px). */
const VANISH_RADIUS = 52;
/** Hidden time before the school swims back in (ms). */
const RESPAWN_MS = 5000;
const SCATTER_MS = 520;

interface FishState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  offsetX: number;
  offsetY: number;
  phase: number;
  size: number;
  hue: number;
}

const FORMATION: ReadonlyArray<readonly [number, number, number, number]> = [
  // offsetX, offsetY, size, hue-rotate deg
  [0, 0, 34, 0],
  [-38, 20, 26, 24],
  [-34, -22, 24, -18],
  [-72, 2, 20, 42],
];

function FishSvg() {
  return (
    <svg viewBox="0 0 48 28" aria-hidden focusable="false">
      <path
        className={styles.tail}
        d="M10 14 L1 5 Q4 14 1 23 Z"
        fill="currentColor"
        opacity="0.75"
      />
      <path
        d="M8 14 Q20 3 34 6 Q44 9 47 14 Q44 19 34 22 Q20 25 8 14 Z"
        fill="currentColor"
      />
      <path d="M22 7 Q27 1 33 5 Q27 8 22 7 Z" fill="currentColor" opacity="0.8" />
      <circle cx="39" cy="12" r="2.1" fill="#06222b" />
      <path
        d="M30 8 Q33 14 30 20"
        fill="none"
        stroke="#06222b"
        strokeWidth="1.6"
        opacity="0.45"
      />
    </svg>
  );
}

export function CursorFish() {
  const [enabled, setEnabled] = useState(false);
  const fishRefs = useRef<Array<HTMLDivElement | null>>([]);
  const bubbleRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setEnabled(fine.matches && !reduced.matches);
    update();
    fine.addEventListener('change', update);
    reduced.addEventListener('change', update);
    return () => {
      fine.removeEventListener('change', update);
      reduced.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const fish: FishState[] = FORMATION.map(([offsetX, offsetY, size, hue], i) => ({
      x: -80 - i * 30,
      y: window.innerHeight * 0.4,
      vx: 0,
      vy: 0,
      angle: 0,
      offsetX,
      offsetY,
      phase: i * 1.7,
      size,
      hue,
    }));

    const cursor = { x: -9999, y: -9999, vx: 0, vy: 0, seen: false };
    const anchor = { x: -80, y: window.innerHeight * 0.4 };
    let mode: 'follow' | 'scatter' | 'hidden' = 'follow';
    let modeUntil = 0;
    let opacity = 0;
    let raf = 0;
    let last = performance.now();
    let running = true;

    const bubbles: Array<{ x: number; y: number; vy: number; life: number }> =
      Array.from({ length: 10 }, () => ({ x: 0, y: 0, vy: 0, life: 0 }));

    const respawn = (now: number) => {
      // Swim back in from the edge nearest the cursor.
      const w = window.innerWidth;
      const h = window.innerHeight;
      const fromLeft = cursor.x < w / 2;
      anchor.x = fromLeft ? -70 : w + 70;
      anchor.y = Math.min(Math.max(cursor.y, 90), h - 90);
      fish.forEach((f, i) => {
        f.x = anchor.x + f.offsetX * (fromLeft ? 1 : -1);
        f.y = anchor.y + f.offsetY;
        f.vx = fromLeft ? 260 : -260;
        f.vy = 0;
        f.angle = fromLeft ? 0 : Math.PI;
        void i;
      });
      mode = 'follow';
      modeUntil = now;
    };

    const scatter = (now: number) => {
      mode = 'scatter';
      modeUntil = now + SCATTER_MS;
      fish.forEach((f) => {
        const dx = f.x - cursor.x;
        const dy = f.y - cursor.y;
        const d = Math.hypot(dx, dy) || 1;
        const burst = 520 + Math.random() * 260;
        f.vx = (dx / d) * burst + (Math.random() - 0.5) * 220;
        f.vy = (dy / d) * burst + (Math.random() - 0.5) * 220;
      });
      bubbles.forEach((b, i) => {
        const f = fish[i % fish.length] ?? fish[0];
        if (!f) return;
        b.x = f.x + (Math.random() - 0.5) * 26;
        b.y = f.y + (Math.random() - 0.5) * 18;
        b.vy = -(36 + Math.random() * 50);
        b.life = 1;
      });
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (cursor.seen) {
        // Smoothed cursor velocity (px/s, frame-rate independent-ish).
        cursor.vx = cursor.vx * 0.7 + (e.clientX - cursor.x) * 18;
        cursor.vy = cursor.vy * 0.7 + (e.clientY - cursor.y) * 18;
      } else {
        cursor.seen = true;
        respawn(performance.now());
      }
      cursor.x = e.clientX;
      cursor.y = e.clientY;
    };

    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const t = now / 1000;

      if (mode === 'scatter' && now >= modeUntil) {
        mode = 'hidden';
        modeUntil = now + RESPAWN_MS;
      } else if (mode === 'hidden' && now >= modeUntil) {
        respawn(now);
      }

      const targetOpacity = mode === 'follow' && cursor.seen ? 0.92 : 0;
      opacity += (targetOpacity - opacity) * Math.min(1, dt * (mode === 'scatter' ? 7 : 2.4));
      if (opacity < 0.01 && mode !== 'follow') opacity = 0;

      if (mode === 'follow' && cursor.seen) {
        // Anchor chases a point that keeps SAFE_DISTANCE from the cursor:
        // approach when far, back away when the cursor closes in.
        const dx = anchor.x - cursor.x;
        const dy = anchor.y - cursor.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        // Trail slightly behind cursor movement, like following food.
        const trailX = cursor.x - cursor.vx * 0.14;
        const trailY = cursor.y - cursor.vy * 0.14;
        const tdx = anchor.x - trailX;
        const tdy = anchor.y - trailY;
        const tDist = Math.hypot(tdx, tdy) || 1;
        let goalX: number;
        let goalY: number;
        if (dist < SAFE_DISTANCE) {
          goalX = cursor.x + ux * SAFE_DISTANCE;
          goalY = cursor.y + uy * SAFE_DISTANCE;
        } else {
          goalX = trailX + (tdx / tDist) * SAFE_DISTANCE;
          goalY = trailY + (tdy / tDist) * SAFE_DISTANCE;
        }
        goalX = Math.min(Math.max(goalX, 46), w - 46);
        goalY = Math.min(Math.max(goalY, 70), h - 56);
        const ease = 1 - Math.exp(-dt * 3.2);
        anchor.x += (goalX - anchor.x) * ease;
        anchor.y += (goalY - anchor.y) * ease;
      }

      let caught = false;
      fish.forEach((f, i) => {
        if (mode === 'follow') {
          // Formation slot rotates slowly so the school feels alive.
          const sway = Math.sin(t * 0.9 + f.phase) * 7;
          const slotX = anchor.x + f.offsetX;
          const slotY = anchor.y + f.offsetY + sway;
          const spring = 14;
          f.vx += (slotX - f.x) * spring * dt;
          f.vy += (slotY - f.y) * spring * dt;

          // Flee: stronger the closer and faster the cursor comes.
          const dx = f.x - cursor.x;
          const dy = f.y - cursor.y;
          const dist = Math.hypot(dx, dy);
          if (cursor.seen && dist < FLEE_RADIUS) {
            const cursorSpeed = Math.hypot(cursor.vx, cursor.vy);
            const urgency = (1 - dist / FLEE_RADIUS) * (1 + Math.min(2.2, cursorSpeed / 700));
            const push = urgency * 2600;
            const d = dist || 1;
            f.vx += (dx / d) * push * dt;
            f.vy += (dy / d) * push * dt;
            if (dist < VANISH_RADIUS) caught = true;
          }
          // Swimming wiggle, perpendicular to travel.
          const speed = Math.hypot(f.vx, f.vy);
          if (speed > 8) {
            const wiggle = Math.sin(t * 11 + f.phase * 3) * 130;
            f.vx += (-f.vy / speed) * wiggle * dt;
            f.vy += (f.vx / speed) * wiggle * dt;
          }
          // Soft walls.
          if (f.x < 34) f.vx += (34 - f.x) * 22 * dt;
          if (f.x > w - 34) f.vx -= (f.x - (w - 34)) * 22 * dt;
          if (f.y < 58) f.vy += (58 - f.y) * 22 * dt;
          if (f.y > h - 44) f.vy -= (f.y - (h - 44)) * 22 * dt;
        }

        const damping = Math.exp(-dt * (mode === 'scatter' ? 2.2 : 3.4));
        f.vx *= damping;
        f.vy *= damping;
        f.x += f.vx * dt;
        f.y += f.vy * dt;

        const speed = Math.hypot(f.vx, f.vy);
        if (speed > 14) {
          const target = Math.atan2(f.vy, f.vx);
          let diff = target - f.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          f.angle += diff * Math.min(1, dt * 10);
        }

        const el = fishRefs.current[i];
        if (el) {
          el.style.opacity = String(opacity);
          el.style.transform =
            `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) ` +
            `translate(-50%, -50%) rotate(${f.angle.toFixed(3)}rad)`;
        }
      });

      if (caught && mode === 'follow') scatter(now);

      bubbles.forEach((b, i) => {
        const el = bubbleRefs.current[i];
        if (!el) return;
        if (b.life > 0) {
          b.life = Math.max(0, b.life - dt * 1.5);
          b.y += b.vy * dt;
          el.style.opacity = String(b.life * 0.85);
          el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        } else {
          el.style.opacity = '0';
        }
      });

      // Cursor velocity decays when the mouse stops.
      cursor.vx *= Math.exp(-dt * 5);
      cursor.vy *= Math.exp(-dt * 5);
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className={styles.layer} aria-hidden>
      {FORMATION.slice(0, FISH_COUNT).map(([, , size, hue], i) => (
        <div
          key={i}
          ref={(el) => {
            fishRefs.current[i] = el;
          }}
          className={styles.fish}
          style={{
            width: size,
            color: '#22d3ee',
            filter: `hue-rotate(${hue}deg) drop-shadow(0 3px 8px rgb(8 145 178 / 0.45))`,
            opacity: 0,
          }}
        >
          <FishSvg />
        </div>
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={`b${i}`}
          ref={(el) => {
            bubbleRefs.current[i] = el;
          }}
          className={styles.bubble}
          style={{
            width: 5 + (i % 4) * 3,
            height: 5 + (i % 4) * 3,
            opacity: 0,
          }}
        />
      ))}
    </div>
  );
}
