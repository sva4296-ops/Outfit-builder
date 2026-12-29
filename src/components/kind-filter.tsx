import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar } from '@/components/filter-bar';
import { SHAPES } from '@/data/garment-shapes';
import type { Category, Garment, Kind } from '@/lib/outfit';

/** Narrows the garments of some categories to one kind. `bar` is null when there is nothing to choose between. */
export function useKindFilter(categories: Category[], garments: Garment[]) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<Kind | 'all'>('all');
  const kinds = categories
    .flatMap((category) => SHAPES[category].map(({ id }) => id))
    .filter((id) => garments.some(({ kind }) => kind === id));
  const kind = chosen !== 'all' && kinds.length > 1 && kinds.includes(chosen) ? chosen : 'all';
  const options: { id: Kind | 'all'; label: string }[] = [
    { id: 'all', label: t('wardrobe.all') },
    ...kinds.map((id) => ({ id, label: t(`kinds.${id}`) })),
  ];

  return {
    kind,
    shown: kind === 'all' ? garments : garments.filter((garment) => garment.kind === kind),
    bar: kinds.length > 1 ? <FilterBar key={categories.join()} options={options} selected={kind} onSelect={setChosen} /> : null,
  };
}
