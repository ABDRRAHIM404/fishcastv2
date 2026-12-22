import { describe, expect, it } from 'vitest';
import {
  localizedSpotDescription,
  localizedSpotName,
  publicSpotName,
} from '@/lib/forecast/ui/spots';

const amkerss = {
  slug: 'massa',
  name: 'Massa',
  nameAr: 'أمقرس',
  nameFr: 'Amkerss',
  description: 'Quiet coast.',
  descriptionAr: 'ساحل هادئ.',
  descriptionFr: 'Côte calme.',
};

describe('forecast spot display names', () => {
  it('preserves the Massa row while displaying the product name Amkerss', () => {
    expect(publicSpotName('massa', 'Massa')).toBe('Amkerss');
    expect(publicSpotName('tifnit', 'Tifnit')).toBe('Tifnit');
  });

  it('selects the localized name and description by locale', () => {
    expect(localizedSpotName(amkerss, 'ar')).toBe('أمقرس');
    expect(localizedSpotName(amkerss, 'fr')).toBe('Amkerss');
    expect(localizedSpotName(amkerss, 'en')).toBe('Amkerss');
    expect(localizedSpotDescription(amkerss, 'ar')).toBe('ساحل هادئ.');
    expect(localizedSpotDescription(amkerss, 'fr')).toBe('Côte calme.');
    expect(localizedSpotDescription(amkerss, 'en')).toBe('Quiet coast.');
  });

  it('falls back to the public name and English description when untranslated', () => {
    const untranslated = { ...amkerss, nameAr: null, descriptionAr: null };
    expect(localizedSpotName(untranslated, 'ar')).toBe('Amkerss');
    expect(localizedSpotDescription(untranslated, 'ar')).toBe('Quiet coast.');
  });
});
