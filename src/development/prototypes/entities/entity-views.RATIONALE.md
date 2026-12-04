# Entity views: rationale

**Placement (owner, 3 Dec, newest wins).** One card per source, never mixed, stacked in the content column at
every width: „Instituții subordonate", then „Întreprinderi publice", then „PNRR". No grid or pair. The cards are
plain siblings of the page's sections, so they take its own gap.

**Belonging.** Both cards use the subordinates section's own build: the shadcn card at `rounded-[28px]`, a
`text-xl font-black` title, the count in an outline chip, a `text-sm` description, and an outline pill for the
action. The subordinates section is the live component, held in its loading state.

**Figures.** Enterprises: with a statement for the year, at a loss, buying through SEAP (counts only; money is
never summed across enterprises), then ANAF's word as a status tally. PNRR: the beneficiary's own reported value
and mean physical progress, then projects by MIPE status. Each card ends with its source's date and „Vezi …".

**No data, no card.** The enterprises card exists when `hasPortfolio(cui)`, which is known without a read, so it
holds its room while it reads. The PNRR card appears once the read names the institution. A failed read shows the
card with „nu s-a putut citi acum": not knowing is never „none".

**Views.** These are compact (counts, list, date), with a link out to the full pages for depth. The menu and „Vezi
mai mult" list the new entries only when there is data. The „nou" tag is for the prototype only.

**Picker.** Sibiu, Bucharest, ASSMB (PNRR only), Tribunalul Sibiu (neither), plus `?fail=` states.
