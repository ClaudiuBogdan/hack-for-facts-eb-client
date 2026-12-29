import { useCallback, useEffect } from 'react';
import { CopiedAnnotationsSchema, TAnnotation } from '@/schemas/charts';
import { useChartStore } from './useChartStore';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';

/**
 * Clipboard utilities for annotations: copy one annotation and paste annotations into the current chart.
 */
export function useCopyPasteAnnotations() {
  const { chart, setAnnotations } = useChartStore();

  const copyAnnotation = useCallback(async (annotationId: string) => {
    const annotation = chart.annotations.find(a => a.id === annotationId);
    if (!annotation) return;

    const clipboardData = {
      type: 'chart-annotations-copy' as const,
      payload: [annotation satisfies TAnnotation],
    };

    try {
      await navigator.clipboard.writeText(JSON.stringify(clipboardData));
      toast.success(t`Annotation copied`);
    } catch {
      toast.error(t`Copying failed`);
    }
  }, [chart.annotations]);

  useEffect(() => {
    const handlePaste = async () => {
      const text = await navigator.clipboard.readText();
      if (!text) return;

      try {
        const parsed = JSON.parse(text);
        const validated = CopiedAnnotationsSchema.safeParse(parsed);
        if (!validated.success) return;

        const incoming = validated.data.payload as ReadonlyArray<TAnnotation>;

        // Remap IDs to avoid collisions and append
        const remapped: TAnnotation[] = incoming.map((a) => ({
          ...a,
          id: crypto.randomUUID(),
        }));

        const next = [...chart.annotations, ...remapped];
        setAnnotations(next);
        const count = remapped.length;
        toast.success(t`Annotations added to the chart: ${count}`);
      } catch {
        // ignore non-JSON clipboard
      }
    };

    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [chart.annotations, setAnnotations]);

  return { copyAnnotation };
}


