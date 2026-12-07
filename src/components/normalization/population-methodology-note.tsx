import { useState } from 'react';
import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import { ChevronDown, Info } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { POPULATION_DATASET_PATH, POPULATION_METHODOLOGY } from '@/lib/population-methodology';

interface PopulationMethodologyNoteProps {
  /** `disclosure` folds the note into one line that opens the full text in place. */
  readonly variant?: 'default' | 'disclosure';
}

export function PopulationMethodologyNote({ variant = 'default' }: Readonly<PopulationMethodologyNoteProps>) {
  const { i18n } = useLingui();
  const [isOpen, setIsOpen] = useState(false);
  const note = (className: string) => (
    <p className={className} role="note">
      {i18n._(POPULATION_METHODOLOGY)}{' '}
      <a className="underline" href={POPULATION_DATASET_PATH}>INS</a>
    </p>
  );

  if (variant === 'default') {
    return note('my-2 text-xs text-muted-foreground');
  }

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="py-2">
      <CollapsibleTrigger className="inline-flex items-center gap-1.5 rounded text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <Info className="size-3.5 shrink-0" aria-hidden="true" />
        {t`Population methodology`}
        <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>{note('mt-1.5 text-xs text-muted-foreground')}</CollapsibleContent>
    </Collapsible>
  );
}
