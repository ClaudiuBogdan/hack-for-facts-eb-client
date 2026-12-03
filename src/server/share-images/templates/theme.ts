// The share-image theme the owner approved on 3 Dec 2026: "split" (a navy brand column beside a white panel), set in
// Inter ("A · Inter, as now"). DESIGN.md: one navy accent, neutral surfaces, navy-first then neutral chart steps.

/** Typography roles: which family sets titles, which sets the big figures, which the rest. */
export type ShareType = {
  readonly text: string
  readonly display: string
  readonly figure: string
  readonly displayWeight: number
  readonly figureWeight: number
  readonly valueWeight: number
  /** Letter spacing as a share of the font size, for the big figures (Inter ExtraBold wants it tight). */
  readonly figureTracking: number
  /** Average advance of the figure face as a share of the font size: what `fitSize` divides by. */
  readonly figureAdvance: number
}

export const INTER_TYPE: ShareType = { text: 'Inter', display: 'Inter', figure: 'Inter', displayWeight: 800, figureWeight: 800, valueWeight: 700, figureTracking: -0.022, figureAdvance: 0.56 }

export type ShareTheme = {
  readonly type: ShareType
  /** The brand column. */
  readonly background: string
  /** The content panel. */
  readonly surface: string
  readonly ink: string
  readonly soft: string
  readonly quiet: string
  readonly rule: string
  /** The headline figure's colour. */
  readonly figure: string
  /** Chart series: the accent first, then neutral steps. */
  readonly series: readonly string[]
  /** Text on each series colour (inside a stacked bar). */
  readonly onSeries: readonly string[]
  readonly brandInk: string
  readonly brandSoft: string
}

const NAVY = '#1241a1'

export const SHARE_THEMES = {
  split: {
    type: INTER_TYPE,
    background: NAVY,
    surface: '#ffffff',
    ink: '#1f1f1f',
    soft: '#474747',
    quiet: '#737373',
    rule: '#e2e2e2',
    figure: NAVY,
    series: [NAVY, '#6f6f6f', '#9a9a9a', '#bdbdbd', '#d6d6d6', '#e8e8e8'],
    onSeries: ['#ffffff', '#ffffff', '#ffffff', '#1f1f1f', '#1f1f1f', '#1f1f1f'],
    brandInk: '#ffffff',
    brandSoft: 'rgba(255, 255, 255, 0.84)',
  },
} as const satisfies Record<string, ShareTheme>
