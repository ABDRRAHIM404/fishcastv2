'use client';

import Image from 'next/image';
import { Fish } from 'lucide-react';
import {
  type Species,
} from '@/types/species';
import { useI18n } from '@/i18n/provider';
import { preferredConditionsSummary } from '@/i18n/presentation';

/**
 * Premium catalog card for the /species page. Shows the full species metadata:
 * names, image, description, and a preferred-conditions summary.
 */
export function SpeciesCatalogCard({ species }: { species: Species }) {
  const { locale, t } = useI18n();
  const conditions = preferredConditionsSummary(t, locale, species.preferredConditions);

  return (
    <article className="group overflow-hidden rounded-lg border border-border/60 bg-card [contain-intrinsic-size:auto_430px] [content-visibility:auto]">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-secondary/50">
        {species.imageUrl ? (
          <Image
            src={species.imageUrl}
            alt={species.commonName}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            loading="lazy"
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Fish className="size-10" aria-hidden />
          </div>
        )}
      </div>
      <div className="space-y-2 p-5">
        <div>
          <h3 className="font-display text-h3 tracking-tight">
            {species.commonName}
          </h3>
          {species.localName || species.scientificName ? (
            <p className="text-sm text-muted-foreground">
              {species.localName ?? ''}
              {species.localName && species.scientificName ? ' · ' : ''}
              {species.scientificName ? (
                <span className="italic">{species.scientificName}</span>
              ) : null}
            </p>
          ) : null}
        </div>
        {species.description ? (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            <span dir="auto">{species.description}</span>
          </p>
        ) : null}
        {conditions ? (
          <p className="text-caption uppercase text-muted-foreground">
            {t('species.prefers')}: <span className="normal-case">{conditions}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}
