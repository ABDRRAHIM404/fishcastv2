'use client';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import styles from './homepage.module.css';

function JumpFishSvg() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bodyId = `jumpBody${uid}`;
  const bellyId = `jumpBelly${uid}`;
  return (
    <svg viewBox="0 0 120 64" className={styles.jumpFishSvg} aria-hidden>
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="45%" stopColor="#0891b2" />
          <stop offset="100%" stopColor="#155e75" />
        </linearGradient>
        <linearGradient id={bellyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#a5f3fc" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {/* tail, wiggling */}
      <g className={styles.jumpTail}>
        <path d="M88 32 L114 12 Q108 32 114 52 Z" fill="#0e7490" />
        <path d="M90 32 L110 20 M90 32 L110 44" stroke="#164e63" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
      </g>
      {/* dorsal fin */}
      <path d="M42 17 Q58 2 76 13 Q60 12 50 20 Z" fill="#0e7490" opacity="0.92" />
      {/* body */}
      <path
        d="M6 32 Q24 12 52 10 Q82 10 94 32 Q82 54 52 54 Q24 52 6 32 Z"
        fill={`url(#${bodyId})`}
      />
      {/* belly light */}
      <path d="M14 38 Q34 52 56 51 Q78 50 88 38 Q70 44 50 43 Q30 42 14 38 Z" fill={`url(#${bellyId})`} />
      {/* back shine + scale arcs */}
      <path d="M18 24 Q42 13 72 17" stroke="#cffafe" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.75" />
      <g stroke="#164e63" strokeWidth="1.6" fill="none" opacity="0.35">
        <path d="M44 18 Q50 32 44 46" />
        <path d="M58 16 Q64 32 58 48" />
        <path d="M72 18 Q78 32 72 46" />
      </g>
      {/* pectoral fin, wiggling */}
      <g className={styles.jumpFin}>
        <path d="M38 38 Q50 38 54 50 Q42 50 36 42 Z" fill="#f59e0b" opacity="0.95" />
      </g>
      {/* gill + mouth + eye */}
      <path d="M30 17 Q38 32 30 47" stroke="#164e63" strokeWidth="2.4" fill="none" opacity="0.6" strokeLinecap="round" />
      <path d="M7 35 Q12 37 16 35" stroke="#083344" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="20" cy="27" r="4.6" fill="#fff" />
      <circle cx="19" cy="27" r="2.6" fill="#082f3a" />
      <circle cx="18" cy="25.8" r="0.9" fill="#fff" />
    </svg>
  );
}

const SPLASH_DROPS = [
  { dx: '-26px', dy: '-30px', delay: '0s', size: '6px' },
  { dx: '-12px', dy: '-42px', delay: '0.04s', size: '5px' },
  { dx: '2px', dy: '-48px', delay: '0.02s', size: '7px' },
  { dx: '16px', dy: '-40px', delay: '0.06s', size: '5px' },
  { dx: '28px', dy: '-26px', delay: '0.03s', size: '6px' },
  { dx: '-34px', dy: '-14px', delay: '0.07s', size: '4px' },
  { dx: '36px', dy: '-12px', delay: '0.08s', size: '4px' },
] as const;

function Splash({ side, active }: { side: 'exit' | 'land'; active: boolean }) {
  return (
    <span
      className={`${styles.splashGroup} ${side === 'exit' ? styles.splashExit : styles.splashLand} ${active ? styles.splashActive : ''}`}
    >
      <span className={styles.splashRing} />
      <span className={`${styles.splashRing} ${styles.splashRing2}`} />
      {SPLASH_DROPS.map((d, i) => (
        <span
          key={i}
          className={styles.splashDrop}
          style={
            {
              '--dx': d.dx,
              '--dy': d.dy,
              '--drop-delay': d.delay,
              width: d.size,
              height: d.size,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * Fish jumps right → left in a clear arc above the section heading when it
 * scrolls into view. Once per entry; re-arms after leaving the viewport.
 */
export function FishJump() {
  const ref = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) setJump(true);
        else setJump(false);
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={styles.jumpZone} aria-hidden>
      <span className={`${styles.jumpShadow} ${jump ? styles.jumpShadowActive : ''}`} />
      <span className={`${styles.jumpFish} ${jump ? styles.jumping : ''}`}>
        <JumpFishSvg />
      </span>
      <Splash side="exit" active={jump} />
      <Splash side="land" active={jump} />
    </div>
  );
}

