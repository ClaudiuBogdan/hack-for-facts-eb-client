/** A profile page's direct purchases by category; on an institution's page each with its first suppliers. */

/** One party's part of a category; `code` only where its own page may be linked (D6). */
export interface CategoryParty {
  readonly key: string
  readonly name: string
  readonly code: string | null
  readonly value: number
}

export interface CategoryParties {
  /** The CPV division. */
  readonly division: string
  readonly name: { readonly ro: string | null; readonly en: string }
  readonly value: number
  /** The purchases that count: the ones the value holds. */
  readonly count: number
  /** The first parties by value; what is left of `value` is everyone else's. Null when they are not known: the category is then drawn whole. */
  readonly parties: readonly CategoryParty[] | null
}

export interface ProfileCategories {
  /** The largest, by value. */
  readonly rows: readonly CategoryParties[]
  /** What the categories past them hold together; null when they hold no money. */
  readonly other: Pick<CategoryParties, 'value' | 'count'> | null
}
