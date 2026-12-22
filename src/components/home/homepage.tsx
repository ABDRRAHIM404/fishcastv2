'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  Clock,
  Fish,
  MapPin,
  Navigation,
  Waves,
  Wind,
} from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { formatTime } from '@/i18n/formatting';
import { localizedSpotName } from '@/lib/forecast-ui/spots';
import { starsForWindow } from '@/lib/forecast-ui/easy';
import type { CustomBestWindow } from '@/lib/custom-points/service';
import type { Spot } from '@/types/spot';
import type { Species } from '@/types/species';
import { CursorFish } from './cursor-fish';
import styles from './homepage.module.css';

interface LiveWindow {
  window: CustomBestWindow;
  spotName: string;
}

/** Live best window for the first spot; honest example until it loads. */
function useLiveWindow(spot: Spot | undefined): LiveWindow | null {
  const [live, setLive] = useState<LiveWindow | null>(null);
  useEffect(() => {
    if (!spot) return;
    let cancelled = false;
    fetch(`/api/conditions?lat=${spot.latitude}&lng=${spot.longitude}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.bestWindow) {
          setLive({ window: data.bestWindow, spotName: spot.name });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [spot]);
  return live;
}

/**
 * Fishing rod scene. Scrolling bends the rod and lowers the hook
 * (CSS variables, rAF-throttled, transform-only).
 */
function RodScene({ spot }: { spot: Spot | undefined }) {
  const { locale, t } = useI18n();
  const live = useLiveWindow(spot);
  const sceneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Cache geometry; never read layout inside the scroll handler, and only
    // run while the hero is on screen. Transform-only writes, no transition
    // chasing the scroll position.
    let top = 0;
    let height = 1;
    let visible = true;
    let raf = 0;
    let last = -1;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      top = rect.top + window.scrollY;
      height = rect.height || 1;
    };
    const update = () => {
      raf = 0;
      if (!visible) return;
      const progress = Math.min(
        1,
        Math.max(0, (window.scrollY + window.innerHeight - top) / (window.innerHeight + height))
      );
      if (Math.abs(progress - last) < 0.004) return;
      last = progress;
      el.style.setProperty('--hook-drop', `${Math.round(progress * 46)}px`);
      el.style.setProperty('--rod-bend', `${(progress * 4).toFixed(2)}deg`);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? false;
        if (visible) onScroll();
      },
      { rootMargin: '80px' }
    );
    measure();
    update();
    io.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
    };
  }, []);

  const range = live
    ? `${formatTime(locale, live.window.start)}–${formatTime(locale, live.window.end)}`
    : '11:00–14:00';
  const fish = live ? starsForWindow(live.window) : 3;
  const swell = live?.window.avgSwellHeightM;
  const wind = live?.window.avgWindKmh;

  return (
    <div ref={sceneRef} className={styles.rodScene}>
      <svg viewBox="0 0 420 340" className={styles.rodSvg} aria-hidden>
        {/* bubbles */}
        <g className={styles.bubbles}>
          <circle cx="300" cy="300" r="5" />
          <circle cx="330" cy="315" r="3.5" />
          <circle cx="272" cy="318" r="2.8" />
          <circle cx="356" cy="292" r="2.4" />
        </g>
        {/* rod + reel */}
        <g className={styles.rodGroup}>
          <path d="M36 330 Q170 205 338 58" className={styles.rodBlank} />
          <path d="M36 330 L92 262" className={styles.rodHandle} />
          <circle cx="104" cy="252" r="17" className={styles.reel} />
          <circle cx="104" cy="252" r="6" className={styles.reelCore} />
          <circle cx="196" cy="176" r="5" className={styles.guide} />
          <circle cx="262" cy="116" r="4" className={styles.guide} />
          <circle cx="338" cy="58" r="3.4" className={styles.guide} />
        </g>
        {/* line + hook + bait */}
        <g className={styles.hookGroup}>
          <path d="M338 58 L338 196" className={styles.line} />
          <path d="M338 196 q0 20 -16 20 q-15 0 -15 -15" className={styles.hook} />
          <circle cx="338" cy="188" r="5" className={styles.bobber} />
          <text x="300" y="238" className={styles.baitFish}>🐟</text>
        </g>
        {/* water */}
        <path
          d="M0 302 Q52 288 105 302 T210 302 T315 302 T420 302 L420 340 L0 340 Z"
          className={styles.water}
        />
        <path d="M0 302 Q52 288 105 302 T210 302 T315 302 T420 302" className={styles.waterLine} />
      </svg>

      <div className={styles.liveCard} aria-label={t('home.hero.bestWindow')}>
        <div className={styles.liveHead}>
          <span>
            {t('home.hero.bestWindow')}
            {live ? ` · ${live.spotName}` : ''}
          </span>
          <span className={styles.liveBadge}>
            {live ? t('home.hero.live') : t('home.hero.example')}
          </span>
        </div>
        <div className={styles.liveRow}>
          <span className={styles.liveWindow} dir="ltr">{range}</span>
          <span className={styles.liveFish} role="img" aria-label={`${fish} / 3`}>
            {'🐟'.repeat(Math.max(fish, 1))}
          </span>
        </div>
        <div className={styles.liveTiles}>
          <span><Waves aria-hidden />{swell != null ? `${swell.toFixed(1)} m` : '1.1 m'}</span>
          <span><Wind aria-hidden />{wind != null ? `${Math.round(wind)} km/h` : '5 km/h'}</span>
          <span>
            <ArrowUpDown aria-hidden />
            {live?.window.highTideTime ? formatTime(locale, live.window.highTideTime) : '11:42'}
          </span>
        </div>
        <div className={styles.scrubber} aria-hidden>
          <span>−24h</span>
          <div className={styles.scrubberTrack}><i /></div>
          <span>+24h</span>
        </div>
      </div>
    </div>
  );
}

/** Detailed drawn fish for the section jump (head points left). */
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
function FishJump() {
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

function SectionLabel({ num, eyebrow }: { num: string; eyebrow: string }) {
  return (
    <p className={styles.label}>
      <span className={styles.labelNum}>{num}</span>
      <span className={styles.labelLine} aria-hidden />
      {eyebrow}
    </p>
  );
}


/** Species flip card: photo only on front, names on the back.
 *  Hover flips on desktop; first tap flips on touch, second tap opens guide. */
function SpeciesCard({ species }: { species: Species }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <Link
      href="/species"
      className={`${styles.speciesCard} ${flipped ? styles.speciesFlipped : ''}`}
      aria-label={species.commonName}
      onClick={(e) => {
        if (!flipped && window.matchMedia('(hover: none)').matches) {
          e.preventDefault();
          setFlipped(true);
        }
      }}
    >
      <span className={styles.speciesInner}>
        <span className={styles.speciesFront}>
          <Image
            src={species.imageUrl as string}
            alt={species.commonName}
            fill
            sizes="(max-width: 767px) 45vw, 22vw"
            className={styles.spotImg}
          />
        </span>
        <span className={styles.speciesBack}>
          <strong>{species.localName ?? species.commonName}</strong>
          <span>{species.commonName}</span>
          {species.scientificName ? <em>{species.scientificName}</em> : null}
        </span>
      </span>
    </Link>
  );
}

export function Homepage({
  spots,
  species,
}: {
  spots: readonly Spot[];
  species: readonly Species[];
}) {
  const { locale, t } = useI18n();
  const heroSpot = spots[0];
  // Owner-picked homepage species, in this order (DB rows/photos).
  const featuredNames = [
    'European Sea Bass',
    'Saddled Bream',
    'Scorpionfish',
    'Common Cuttlefish',
  ];
  const speciesPhotos = featuredNames
    .map((name) => species.find((s) => s.commonName === name && s.imageUrl))
    .filter((s): s is Species => Boolean(s));

  return (
    <div className={styles.home}>
      <CursorFish />
      <nav className={styles.pillNav} aria-label={t('nav.primary')}>
        <a href="#pick">{t('home.nav.pick')}</a>
        <a href="#best">{t('home.nav.best')}</a>
        <a href="#spots">{t('home.nav.spots')}</a>
        <a href="#species">{t('home.nav.species')}</a>
      </nav>

      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.label}>
            <span className={styles.labelNum}>00</span>
            <span className={styles.labelLine} aria-hidden />
            {t('home.hero.eyebrow')}
          </p>
          <h1 className={styles.heroTitle}>
            {t('home.hero.titleA')}{' '}
            <span className={styles.accent}>{t('home.hero.titleB')}</span>
          </h1>
          <p className={styles.heroSub}>{t('home.hero.sub')}</p>
          <div className={styles.heroActions}>
            <Link href="/map" className={styles.ctaPrimary}>
              <MapPin aria-hidden /> {t('home.pickPoint')}
            </Link>
            <Link href="/spots" className={styles.ctaGhost}>
              {t('home.seeSpots')} <ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
        <div className={styles.heroRod}>
          <RodScene spot={heroSpot} />
        </div>
      </section>

      <section id="pick" className={`${styles.band} ${styles.bandAlt}`}>
        <FishJump />
        <SectionLabel num="01" eyebrow={t('home.pick.eyebrow')} />
        <h2 className={styles.bandTitle}>{t('home.pick.title')}</h2>
        <p className={styles.bandBody}>{t('home.pick.body')}</p>
        <ol className={styles.steps}>
          {(
            [
              [Navigation, 'home.pick.step1'],
              [MapPin, 'home.pick.step2'],
              [Bookmark, 'home.pick.step3'],
              [Fish, 'home.pick.step4'],
            ] as const
          ).map(([Icon, key], i) => (
            <li key={key} className={styles.step}>
              <span className={styles.stepNum}>0{i + 1}</span>
              <Icon aria-hidden />
              <span>{t(key)}</span>
            </li>
          ))}
        </ol>
        <Link href="/map" className={styles.ctaPrimary}>
          {t('home.pick.cta')} <ArrowRight aria-hidden />
        </Link>
      </section>

      <section id="best" className={styles.band}>
        <SectionLabel num="02" eyebrow={t('home.best.eyebrow')} />
        <h2 className={styles.bandTitle}>
          {t('home.best.title')} <span aria-hidden>🐟🐟🐟</span>
        </h2>
        <p className={styles.bandBody}>{t('home.best.body')}</p>
        <div className={styles.rules}>
          {(
            [
              [ArrowUpDown, 'home.best.rule1'],
              [Waves, 'home.best.rule2'],
              [Wind, 'home.best.rule3'],
            ] as const
          ).map(([Icon, key]) => (
            <div key={key} className={styles.rule}>
              <Icon aria-hidden />
              <span>{t(key)}</span>
            </div>
          ))}
        </div>
        <p className={styles.bandBody}>
          <Clock aria-hidden className={styles.inlineIcon} /> {t('home.best.tabs')}
        </p>
        <Link href="/forecast" className={styles.ctaPrimary}>
          {t('home.best.cta')} <ArrowRight aria-hidden />
        </Link>
      </section>

      <section id="spots" className={`${styles.band} ${styles.bandAlt}`}>
        <FishJump />
        <SectionLabel num="03" eyebrow={t('home.spots.eyebrow')} />
        <h2 className={styles.bandTitle}>{t('home.spots.title')}</h2>
        <p className={styles.bandBody}>{t('home.spots.body')}</p>
        {spots.length ? (
          <div className={styles.spotGrid}>
            {spots.map((spot) => {
              const name = localizedSpotName(spot, locale);
              return (
                <Link
                  key={spot.id}
                  href={`/spots/${spot.slug}`}
                  className={styles.spotCard}
                  aria-label={t('home.spots.viewSpot', { spot: name })}
                >
                  {spot.imageUrl ? (
                    <Image
                      src={spot.imageUrl}
                      alt={name}
                      fill
                      sizes="(max-width: 767px) 92vw, (max-width: 1199px) 45vw, 30vw"
                      className={styles.spotImg}
                    />
                  ) : null}
                  <span className={styles.spotShade} aria-hidden />
                  <span className={styles.spotFish} aria-hidden>🐟</span>
                  <span className={styles.spotName}>
                    {name}
                    <ArrowRight aria-hidden />
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className={styles.bandBody}>{t('home.spots.empty')}</p>
        )}
        <Link href="/spots" className={styles.ctaGhost}>
          {t('home.spots.cta')} <ArrowRight aria-hidden />
        </Link>
      </section>

      <section id="species" className={styles.band}>
        <SectionLabel num="04" eyebrow={t('home.species.eyebrow')} />
        <h2 className={styles.bandTitle}>{t('home.species.title')}</h2>
        <p className={styles.bandBody}>{t('home.species.body')}</p>
        {speciesPhotos.length ? (
          <div className={styles.speciesGrid}>
            {speciesPhotos.map((s) => (
              <SpeciesCard key={s.id} species={s} />
            ))}
          </div>
        ) : null}
        <Link href="/species" className={styles.ctaPrimary}>
          {t('home.species.cta')} <ArrowRight aria-hidden />
        </Link>
      </section>

      <section className={styles.final}>
        <div className={styles.school} aria-hidden>
          <span>🐟</span><span>🐟</span><span>🐟</span><span>🐟</span><span>🐟</span>
        </div>
        <h2 className={styles.finalTitle}>{t('home.final.title')}</h2>
        <p>{t('home.final.body')}</p>
        <Link href="/map" className={styles.ctaDark}>
          <MapPin aria-hidden /> {t('home.pickPoint')}
        </Link>
      </section>

      <footer className={styles.footer}>
        <span>
          <Fish aria-hidden /> FishCast
        </span>
        <p>{t('home.footer')}</p>
      </footer>
    </div>
  );
}
