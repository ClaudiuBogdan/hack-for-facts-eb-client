import { useLingui } from '@lingui/react';
import { POPULATION_DATASET_PATH, POPULATION_METHODOLOGY } from '@/lib/population-methodology';

export function PopulationMethodologyNote() {
  const { i18n } = useLingui();
  return (
    <p className="my-2 text-xs text-muted-foreground" role="note">
      {i18n._(POPULATION_METHODOLOGY)}{' '}
      <a className="underline" href={POPULATION_DATASET_PATH}>INS</a>
    </p>
  );
}
