// Shared chart tokens also feed SVG marks and the data tables in the visual edition.
export const PALETTE = [
  '[--ink:#122e68] [--blue:#204daf] [--middle:#749fed] [--light:#b7d3ff] [--red:#df5128] [--decline:#c43140] [--decline-deep:#821530] [--land:#edf3ff] [--edge:#8193b0]',
  'dark:[--ink:#c2d6ff] dark:[--blue:#85aeff] dark:[--middle:#5278c9] dark:[--light:#3e609c] dark:[--red:#ff8456] dark:[--decline:#ff858e] dark:[--decline-deep:#ffc0c6] dark:[--land:#192b49] dark:[--edge:#7889a1]',
  '[--paper:hsl(var(--background))] [--fog:hsl(var(--foreground)/0.1)]',
  '[&_[data-trend=down]]:text-(--decline) [&_[data-trend=down][data-share-loss=true]]:text-(--decline-deep) [&_[data-trend=up]]:text-(--blue) [&_[data-trend=flat]]:text-muted-foreground [&_[data-loss=true]]:bg-(--decline)',
].join(' ')

export const LEGEND =
  'flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium @min-[381px]/edition:text-[13px] @min-[761px]/edition:gap-x-5 @min-[761px]/edition:text-sm [&_span]:inline-flex [&_span]:items-center [&_span]:gap-2'
export const RATIO =
  'text-[clamp(70px,9cqw,112px)] leading-[0.98] font-[670] tracking-[-0.048em] tabular-nums [&_span]:ml-[0.32em] [&_span]:text-[0.41em] [&_span]:font-[530] [&_span]:tracking-[-0.04em]'
export const ANNOTATION =
  'mt-6 border-l-[3px] border-(--blue) bg-(--land) px-4 py-3.5 text-[clamp(16px,1.65cqw,19px)] leading-normal text-pretty tabular-nums'
export const DELTA = 'items-center gap-2.5 border-t text-[15px] tabular-nums [&_strong]:ml-auto'
export const HINT = 'max-w-[77ch] text-[13px] leading-snug text-pretty text-muted-foreground'
export const SMALL = '[&_small]:block [&_small]:text-sm [&_small]:leading-snug [&_small]:text-muted-foreground'
