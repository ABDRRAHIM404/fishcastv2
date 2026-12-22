'use client';
import { Fish } from 'lucide-react';
import { useI18n } from '@/i18n/provider';
import type { Spot } from '@/types/spot';
import type { Species } from '@/types/species';
import { CursorFish } from './cursor-fish';
import { BestTimeSection, FinalCta, HeroSection, PickSection, SpeciesSection, SpotsSection } from './home-sections';
import styles from './homepage.module.css';

export function Homepage({ spots, species }: { spots: readonly Spot[]; species: readonly Species[] }) {
  const { t } = useI18n();
  const featuredNames = ['European Sea Bass', 'Saddled Bream', 'Scorpionfish', 'Common Cuttlefish'];
  const speciesPhotos = featuredNames.map((name) => species.find((s) => s.commonName === name && s.imageUrl)).filter((s): s is Species => Boolean(s));
  return (
    <div className={styles.home}>
      <CursorFish />
      <nav className={styles.pillNav} aria-label={t('nav.primary')}>
        <a href="#pick">{t('home.nav.pick')}</a>
        <a href="#best">{t('home.nav.best')}</a>
        <a href="#spots">{t('home.nav.spots')}</a>
        <a href="#species">{t('home.nav.species')}</a>
      </nav>
      <HeroSection spot={spots[0]} />
      <PickSection />
      <BestTimeSection />
      <SpotsSection spots={spots} />
      <SpeciesSection speciesPhotos={speciesPhotos} />
      <FinalCta />
      <footer className={styles.footer}>
        <span><Fish aria-hidden /> FishCast</span>
        <p>{t('home.footer')}</p>
      </footer>
    </div>
  );
}
