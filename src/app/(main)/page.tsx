import { unstable_rethrow } from 'next/navigation';
import { Homepage } from '@/components/home/homepage';
import { getActiveSpots } from '@/lib/spots/queries';
import { getSpeciesCatalog } from '@/lib/species/queries';
import type { Spot } from '@/types/spot';
import type { Species } from '@/types/species';

export default async function HomePage() {
  let spots: Spot[] = [];
  let species: Species[] = [];
  try {
    [spots, species] = await Promise.all([getActiveSpots(), getSpeciesCatalog()]);
  } catch (error) {
    unstable_rethrow(error);
    console.error('Homepage data unavailable', error);
  }
  return <Homepage spots={spots} species={species} />;
}
