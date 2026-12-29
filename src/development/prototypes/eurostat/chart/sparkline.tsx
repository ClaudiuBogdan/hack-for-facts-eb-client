import { cn } from '@/lib/utils'
import { SPARK, type Preview } from './preview'

/** The shape of the two series, each on the indicator's own scale. The values are printed beside it. */
export function Sparkline({
  preview,
  className,
}: {
  readonly preview: Preview
  readonly className?: string
}) {
  return (
    <svg
      viewBox={`0 0 ${SPARK.width} ${SPARK.height}`}
      preserveAspectRatio="none"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('overflow-visible', className)}
      aria-hidden="true"
    >
      {preview.zero === null ? null : (
        <path
          d={`M0 ${preview.zero}H${SPARK.width}`}
          className="stroke-border"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {preview.peerLines.map((line) => (
        <path
          key={line}
          d={line}
          className="stroke-chart-2"
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {preview.homeLines.map((line) => (
        <path
          key={line}
          d={line}
          className="stroke-primary"
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {preview.marker ? (
        <path
          d={preview.marker}
          className="stroke-primary"
          strokeWidth={5.5}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  )
}
