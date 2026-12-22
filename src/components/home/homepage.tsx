'use client';

import { useEffect, useRef, useState } from 'react';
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

/** Fish jumps right → left over the section when it scrolls into view. */
function FishJump() {
  const ref = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setJump(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={styles.jumpZone} aria-hidden>
      <span className={`${styles.jumpFish} ${jump ? styles.jumping : ''}`}>🐟</span>
      <span className={`${styles.splash} ${jump ? styles.splashing : ''}`} />
      <span className={`${styles.splash} ${styles.splash2} ${jump ? styles.splashing : ''}`} />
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
              <Link key={s.id} href="/species" className={styles.speciesCard}>
                <span className={styles.speciesInner}>
                  <span className={styles.speciesFront}>
                    <Image
                      src={s.imageUrl as string}
                      alt={s.commonName}
                      fill
                      sizes="(max-width: 767px) 45vw, 22vw"
                      className={styles.spotImg}
                    />
                    <span className={styles.speciesShade} aria-hidden />
                    <span className={styles.speciesName}>
                      <strong>{s.localName ?? s.commonName}</strong>
                      <span>{s.commonName}</span>
                    </span>
                  </span>
                  <span className={styles.speciesBack}>
                    <strong>{s.localName ?? s.commonName}</strong>
                    <span>{s.commonName}</span>
                    {s.scientificName ? <em>{s.scientificName}</em> : null}
                  </span>
                </span>
              </Link>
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
