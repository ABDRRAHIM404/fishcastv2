'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpDown, Bookmark, Clock, Fish, MapPin, Navigation, Waves, Wind } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import { localizedSpotName } from '@/lib/forecast/ui/spots';
import type { Spot } from '@/types/spot';
import type { Species } from '@/types/species';
import { FishJump } from './fish-jump';
import { RodScene } from './rod-scene';
import styles from './homepage.module.css';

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


export function HeroSection({ spot }: { spot: Spot | undefined }) {
  const { t } = useI18n();
  return (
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
          <RodScene spot={spot} />
        </div>
      </section>

  );
}

export function PickSection() {
  const { t } = useI18n();
  return (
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

  );
}

export function BestTimeSection() {
  const { t } = useI18n();
  return (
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

  );
}

export function SpotsSection({ spots }: { spots: readonly Spot[] }) {
  const { locale, t } = useI18n();
  return (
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

  );
}

export function SpeciesSection({ speciesPhotos }: { speciesPhotos: readonly Species[] }) {
  const { t } = useI18n();
  return (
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

  );
}

export function FinalCta() {
  const { t } = useI18n();
  return (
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

  );
}

