import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { holdsOldPortal } from '@/features/procurement/lib/direct-years'
import { oldPortalText } from '@/features/procurement/lib/home-format'
import { procurementRecordPath } from '@/features/procurement/lib/record-path'
import { cell, mdText, mdUrl } from '@/lib/markdown-text'
import { localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { paymentGrainsOf, type CompanyProcurementRead, type ProcurementRecordRow } from '../lib/company-procurement-read'
import { legalFormName } from '../lib/company-legal-forms'
import { buildCompanyProfileModel, caenEdition, type CompanyMoneyRead } from '../lib/company-profile-model'
import {
  awardsLede,
  commitmentsListText,
  directPurchasesPeriod,
  flowCount,
  flowLabel,
  flowPeriod,
  ifrsFormLabel,
  negativeYearText,
  noDirectPurchasesText,
  noPublicMoneyText,
  pnrrBatchesText,
  pnrrCorrectionText,
  recordsCount,
  recordsWindow,
  statusText,
} from '../lib/company-profile-text'
import { yearRowsOf, type YearRow } from '../lib/company-years-rows'
import type { CompanySeoSnapshot } from '../seo/company-seo-snapshot'

/**
 * `/companies/$cui` for agents, in markdown (owner's D3: each data page writes its own markdown from its own data).
 *
 * Written from the profile the server's loader rendered, with no React render, plus the payers read for markdown
 * only (`loadCompanyMarkdownExtras`, owner's Q1 of 30 Nov 2026). It prints only what the page shows (C13): the
 * registry facts of the head, every filed year's turnover, net result and employees (the chart's gaps kept), public
 * money by year with PNRR commitments apart (an obligation, not a payment), the full activity list (D2: behind a
 * button on the page), and the sources. A closed company (PRIV-GC4D) has no markdown (`hasCompanyMarkdown`).
 *
 * The SEAP records stand in it twice, counted separately: the totals of „Bani publici" and the lists that name buyers.
 * Each sentence names the set it counts (its years, its list), so that no two of them read against each other.
 */

export type CompanyMarkdownLoaderData = {
  readonly cui: string
  readonly profile?: PrivateCompanyProfile
  readonly seo?: CompanySeoSnapshot
  readonly ssrStatus?: 'timed-out'
}

/**
 * The payers, read for this markdown request alone; `unreadable`: busy, slow or failed, said as such. And the public
 * money, which the server's page render no longer reads (owner, 11 December 2026), read here for the markdown alone:
 * `failed` when slow or failed, said as such — never "none".
 */
export type CompanyMarkdownExtras = {
  readonly payers: { readonly status: 'ok'; readonly read: CompanyProcurementRead } | { readonly status: 'unreadable' }
  readonly money?: CompanyMoneyRead
}

export type CompanyMarkdownInput = {
  readonly loaderData: CompanyMarkdownLoaderData
  readonly head: { readonly title?: string; readonly description?: string; readonly canonical?: string }
  readonly locale: SeoLocale
  readonly siteUrl: string
  /** This view's query, re-encoded by the caller (`?plati=contracte`), or empty. */
  readonly search: string
  readonly extras?: CompanyMarkdownExtras
  readonly now?: Date
}

/** The instruments that SEAP records: their amounts are what was awarded. */
const SEAP_FLOWS: ReadonlySet<string> = new Set(['procurement_contract', 'direct_acquisition'])

/** An open company the server rendered: the only one with a markdown form (a closed one answers HTML, its `.md` a 404). */
export function hasCompanyMarkdown(loaderData: CompanyMarkdownLoaderData): boolean {
  return loaderData.seo?.open === true && loaderData.profile !== undefined && loaderData.ssrStatus !== 'timed-out'
}

const PUBLISHERS: Readonly<Record<string, string>> = { anaf: 'ANAF', mfp: 'Ministerul Finanțelor' }

export function renderCompanyMarkdown(input: CompanyMarkdownInput): string {
  const { loaderData, head, locale, siteUrl, search } = input
  const { profile, seo } = loaderData
  const now = input.now ?? new Date()
  const numberLocale = locale === 'en' ? 'en-GB' : 'ro-RO'
  const cui = seo?.cui ?? loaderData.cui
  // Every address is built from the CUI and the re-encoded query, never from the raw request.
  const path = `/companies/${encodeURIComponent(cui)}`
  const t = translatorFor(locale, path)
  const htmlUrl = `${siteUrl}${path}${search}`
  const front = [
    '---',
    `title: ${JSON.stringify(head.title ?? `CUI ${cui}`)}`,
    `description: ${JSON.stringify(head.description ?? '')}`,
    `url: ${JSON.stringify(htmlUrl)}`,
    ...(head.canonical ? [`canonical: ${JSON.stringify(head.canonical)}`] : []),
    `language: ${locale}`,
    `cui: ${JSON.stringify(cui)}`,
    'currency: RON',
    `retrieved: ${now.toISOString()}`,
    '---',
    '',
  ]
  if (!profile || !seo) {
    return [...front, `# CUI ${mdText(cui)}`, '', t._(msg`Datele acestei firme nu au putut fi citite acum. Încercați din nou peste câteva secunde.`), ''].join('\n')
  }

  // The money read for this markdown (`extras.money`); without it, the profile's own (unreadable when read without it).
  const model = buildCompanyProfileModel(profile, { now, ...(input.extras?.money ? { money: input.extras.money } : {}) })
  const lei = (value: number | null | undefined) => (typeof value === 'number' ? `${new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 }).format(value)} lei` : '—')
  const whole = (value: number | null | undefined) => (typeof value === 'number' ? new Intl.NumberFormat(numberLocale).format(value) : '—')

  const form = legalFormName(profile.legalForm, (descriptor) => t._(descriptor))
  const facts = [
    form,
    model.place.label ? mdText(model.place.label) : null,
    `CUI ${mdText(cui)}`,
    // As the head chip says it, in the page's language (a conflict and an unqualified CUI included), never the raw name.
    `${t._(msg`Stare`)}: ${mdText(statusText(model))}`,
    model.recordedYear ? t._(msg`înregistrată la ONRC în ${model.recordedYear}`) : null,
  ].filter((fact): fact is string => Boolean(fact))
  const lines = [...front, `# ${mdText(seo.name)}`, '', facts.join(' · '), '']
  if (model.mainActivity) {
    // ANAF's fiscal code is a source observation, not a main activity: named as the page's activities band names it.
    const label = model.mainActivity.label ? ` ${mdText(model.mainActivity.label)}` : ''
    lines.push(t._(msg`Cod CAEN fiscal ANAF: ${`${mdText(model.mainActivity.code)}${label}`}`), '')
  }

  // The statements, every year from the first to the last: a year with none is a gap, never a zero.
  // The chart's own years, those held only in the publisher's IFRS file included, each marked as the chart marks it.
  const yearRows = yearRowsOf(model)
  if (yearRows.length > 0) {
    // The net result as the evaluator admits it; where it is held for want of a typed loss, the admitted profit stands
    // apart under its own name, as the page names it (`netLineName`): a profit is never called the net result.
    const netResult = new Map(model.series.netResult.map((point) => [point.year, point.value]))
    const profit = new Map(model.series.net.filter((point) => point.kind === 'profit').map((point) => [point.year, point.value]))
    const publisher = (row: YearRow) => [row.publisher ? (PUBLISHERS[row.publisher] ?? row.publisher) : '—', row.form === 'ifrs' ? ifrsFormLabel() : null].filter((part) => part !== null).join(' · ')
    const profitColumn = profit.size > 0
    lines.push(
      `## ${t._(msg`Situațiile financiare, an cu an`)}`,
      '',
      `| ${t._(msg`An`)} | ${t._(msg`Cifra de afaceri`)} | ${t._(msg`Rezultat net`)} |${profitColumn ? ` ${t._(msg`Profit net`)} |` : ''} ${t._(msg`Salariați`)} | ${t._(msg`Publicat de`)} |`,
      profitColumn ? '|---|---:|---:|---:|---:|---|' : '|---|---:|---:|---:|---|',
      ...yearRows.map(
        (row) =>
          `| ${row.year} | ${cell(lei(row.turnover))} | ${cell(lei(row.ifrsFile ? row.net.value : netResult.get(row.year)))} |${profitColumn ? ` ${cell(lei(profit.get(row.year)))} |` : ''} ${cell(whole(row.employees))} | ${cell(publisher(row))} |`,
      ),
      '',
      t._(msg`Sume în lei, la prețuri curente, din situațiile financiare depuse.`),
      '',
    )
  }

  // Public money by year, as the chart draws it; commitments stay out of the payments, as they stay out of the bars.
  const payers = input.extras?.payers
  const { money } = model
  // Nothing to show of any kind: the page's one text, in place of the money and of the empty lists.
  const nothingShown =
    money.status === 'ready' && money.receivedCount === 0 && money.commitments.count === 0 && payers?.status === 'ok' && paymentGrainsOf(payers.read).length === 0
  const moneyRead = input.extras?.money
  const moneyRows = (moneyRead ? (moneyRead.status === 'ready' ? moneyRead.data : null) : profile.publicMoney)?.byYear ?? []
  // No year with a direct purchase: no column of dashes either, which would read as "none" (CSEO-034).
  const directShown = money.byYear.some((year) => year.direct !== 0)
  const receipts = money.flows.filter((flow) => flow.receipt)
  const years = money.byYear.filter((year) => directShown || year.contracts !== 0 || year.other !== 0 || year.otherZero)
  if (money.status !== 'ready') {
    // Not read (slow or failed): said so, never left out — a missing section reads as "no public money".
    lines.push(`## ${t._(msg`Bani publici`)}`, '', t._(msg`Banii publici ai firmei nu au putut fi citiți acum; pagina îi arată.`), '')
  } else if (receipts.length > 0 || money.commitments.count > 0) {
    lines.push(`## ${t._(msg`Bani publici`)}`, '')
    if (years.length > 0) {
      const amount = (value: number) => (value ? lei(value) : '—')
      // Before the direct purchases' first year their cell is not a "none", as in the page's table.
      const directAmount = (year: (typeof years)[number]) =>
        money.directPurchases && year.year < money.directPurchases.fromYear ? t._(msg`neincluse`) : amount(year.direct)
      const otherAmount = (year: (typeof years)[number]) => (year.otherZero ? lei(0) : amount(year.other))
      const label = (year: (typeof years)[number]) => (money.openYears.includes(year.year) ? t._(msg`${year.year} (parțial)`) : String(year.year))
      lines.push(
        directShown
          ? `| ${t._(msg`An`)} | ${cell(flowLabel('procurement_contract'))} | ${cell(flowLabel('direct_acquisition'))} | ${t._(msg`PNRR și buget`)} |`
          : `| ${t._(msg`An`)} | ${cell(flowLabel('procurement_contract'))} | ${t._(msg`PNRR și buget`)} |`,
        directShown ? '|---|---:|---:|---:|' : '|---|---:|---:|',
        ...years.map((year) =>
          directShown
            ? `| ${label(year)} | ${cell(amount(year.contracts))} | ${cell(directAmount(year))} | ${cell(otherAmount(year))} |`
            : `| ${label(year)} | ${cell(amount(year.contracts))} | ${cell(otherAmount(year))} |`,
        ),
        '',
      )
      const negativeYear = negativeYearText(model)
      if (negativeYear) lines.push(negativeYear, '')
    }
    lines.push(
      ...receipts.map((flow) => {
        // The years and the kind of record each total counts: the lists below count others.
        const counted = [flowLabel(flow.flowType), flowPeriod(flow.flowType, moneyRows)].filter((part) => part !== null).join(', ')
        return `- ${mdText(counted)}: ${flow.total === null ? t._(msg`valoare nepublicată`) : lei(flow.total)} (${flowCount(flow.flowType, flow.count)})`
      }),
    )
    // Commitments with no published value are still said: a count without a sum is not "none".
    if (money.commitments.count > 0) {
      const pledged = { amount: money.commitments.total > 0 ? lei(money.commitments.total) : t._(msg`valoare nepublicată`) }
      lines.push(`- ${t._(msg`Angajamente PNRR, de ${pledged.amount}: obligații asumate, nu plăți; nu sunt adunate cu plățile.`)}`)
      const list = commitmentsListText(model)
      if (list) lines.push(`  - ${list}`)
    }
    if (receipts.some((flow) => SEAP_FLOWS.has(flow.flowType))) lines.push('', t._(msg`Valorile din SEAP sunt cele atribuite, nu ce s-a plătit efectiv.`))
    const batches = pnrrBatchesText(model)
    if (batches) lines.push('', batches)
    const correction = pnrrCorrectionText(model)
    if (correction) lines.push('', correction)
    const period = directPurchasesPeriod(model)
    if (period) lines.push('', period)
    if (money.oldPortal) lines.push('', oldPortalText())
    lines.push('')
  } else if (nothingShown) {
    lines.push(`## ${t._(msg`Bani publici`)}`, '', noPublicMoneyText(model), '')
  }

  if (payers && !nothingShown) {
    lines.push(`## ${t._(msg`Cine cumpără de la firmă (SEAP)`)}`, '')
    if (payers.status === 'unreadable') {
      lines.push(t._(msg`Cumpărătorii din SEAP nu au putut fi citiți acum; pagina îi arată.`), '')
    } else {
      // The same instrument's total above, where the section prints one: named beside its list, never read as the list's.
      const totalApart = (flowType: string) => {
        const total = receipts.find((flow) => flow.flowType === flowType && flow.count > 0)
        if (!total) return []
        const records = flowCount(flowType, total.count)
        return [t._(msg`Totalul de la „Bani publici” (${records}) e numărat separat și nu se adună cu lista.`)]
      }
      lines.push(...payerLines(payers.read, noDirectPurchasesText(model), { t, lei, whole, totalApart }, siteUrl, locale, money.oldPortal))
    }
  }

  // The full activity list (D2): on the page, all but the first groups sit behind a button.
  if (model.activities.groups.length > 0) {
    lines.push(`## ${t._(msg`Activități înregistrate (CAEN)`)}`, '')
    for (const group of model.activities.groups) {
      // Each group's CAEN edition, as the page names it: the same digits mean different activities in Rev.2 and Rev.3.
      // A division known only by its number already names its edition in the label (`groupLabel`): said once (CSEO-036).
      const named = group.revision ? `CAEN ${caenEdition(group.revision)}` : null
      const edition = named && !group.label.includes(named) ? ` (${named})` : ''
      lines.push(`### ${mdText(group.label)}${edition}`, '', ...group.activities.map((row) => `- ${mdText(row.code)}${row.label ? ` ${mdText(row.label)}` : ''}`), '')
    }
  }

  const sources = [
    `- ${t._(msg`Registrul comerțului (ONRC).`)}`,
    ...(profile.fiscal.recorded ? [`- ${t._(msg`Datele fiscale publice ale ANAF.`)}`] : []),
    ...model.statementSources.map((source) =>
      source.publisher
        ? `- ${t._(msg`Situațiile financiare ${source.first}–${source.last}, publicate de ${PUBLISHERS[source.publisher] ?? source.publisher}.`)}`
        : `- ${t._(msg`Situațiile financiare ${source.first}–${source.last}.`)}`,
    ),
    ...(money.flows.length > 0 ? [`- ${t._(msg`Banii publici: SEAP (e-licitatie.ro), PNRR și execuția bugetară.`)} [SEAP](https://www.e-licitatie.ro/)`] : []),
  ]
  lines.push(`## ${t._(msg`Surse`)}`, '', ...sources, '')
  lines.push(
    `## ${t._(msg`Alte forme ale paginii`)}`,
    '',
    `- [${t._(msg`Pagina (HTML)`)}](${htmlUrl})`,
    `- [${locale === 'en' ? 'Română' : 'English'}](${localizedPageUrl({ siteUrl, path, locale: locale === 'en' ? 'ro' : 'en' })})`,
    `- [${t._(msg`Parametrii adresei`)}](${siteUrl}/ai/companies-parameters.json)`,
    `- [${t._(msg`Ghidul site-ului pentru agenți`)}](${siteUrl}/llms.txt)`,
    '',
  )
  return lines.join('\n')
}

type Formatters = {
  readonly t: ReturnType<typeof translatorFor>
  readonly lei: (value: number | null | undefined) => string
  readonly whole: (value: number | null | undefined) => string
  /** The sentence that sets the total of „Bani publici" apart from an instrument's list; none without a total. */
  readonly totalApart: (flowType: string) => readonly string[]
}

/** The payers the page's SEAP part lists: contracts and direct purchases, or the page's sentence (`noDirect`) where it lists none. */
function payerLines(read: CompanyProcurementRead, noDirect: string | null, { t, lei, whole, totalApart }: Formatters, siteUrl: string, locale: SeoLocale, oldPortalSaid: boolean): string[] {
  const lines: string[] = []
  const subject = (row: ProcurementRecordRow) => {
    // Company rows carry no per-record decision. Keep direct purchases generic even when some pages open (PROC-007).
    const kind = row.grain === 'direct_acquisition' ? t._(msg`Achiziție directă`) : null
    const label = kind ?? (mdText(row.title) || mdText(row.id))
    if (!row.id || row.id === '.' || row.id === '..') return label
    const path = procurementRecordPath(row.grain, row.id)
    const url = mdUrl(localizedPageUrl({ siteUrl, path, locale }))
    return url ? `[${label}](${url})` : label
  }
  const newest = (rows: readonly ProcurementRecordRow[]) => rows.length === 0 ? [] : [
    `${t._(msg`Cele mai recente`)}:`,
    '',
    `| ${t._(msg`Data`)} | ${t._(msg`Cumpărător`)} | ${t._(msg`Obiect`)} | ${t._(msg`Valoare`)} |`,
    '|---|---|---|---:|',
    ...rows.map((row) => `| ${cell(row.date ?? '—')} | ${mdText(row.authority.name ?? '—')} | ${subject(row)} | ${cell(row.framework ? '—' : lei(row.valueRon))} |`),
    '',
  ]

  lines.push(`### ${t._(msg`Contracte`)}`, '')
  if (read.contracts.status === 'failed') lines.push(t._(msg`Contractele nu au putut fi citite acum; pagina le arată.`), '')
  else if (read.contracts.value === null || read.contracts.value.count === 0) {
    // The list's own state, in one wording for no answer and for zero: neither says that the firm won nothing.
    lines.push([t._(msg`Lista contractelor atribuite nu are înregistrări publicate pentru acest CUI.`), ...totalApart('procurement_contract')].join(' '), '')
  } else {
    const contracts = read.contracts.value
    lines.push([awardsLede(contracts), ...totalApart('procurement_contract')].join(' '), '', ...newest(contracts.recent))
  }

  // No list on the page: its sentence, or nothing where the API states no period.
  if (!paymentGrainsOf(read).includes('achizitii-directe')) return noDirect ? [...lines, `### ${t._(msg`Achiziții directe`)}`, '', noDirect, ''] : lines
  lines.push(`### ${t._(msg`Achiziții directe`)}`, '')
  if (read.directAcquisitions.status === 'failed') {
    lines.push(t._(msg`Achizițiile directe nu au putut fi citite acum; pagina le arată.`), '')
    return lines
  }
  const direct = read.directAcquisitions.value
  const { stats } = direct
  // The list and the total above are one source's: the records the total leaves out are said, nothing is set apart.
  if (stats.count) {
    const listed = recordsCount(stats.count)
    // The list's count holds every purchase SEAP records for the firm, those that never took place too; the sums do not.
    const held =
      stats.withValue !== null && stats.withValue < stats.count
        ? t._(msg`Lista cuprinde ${listed}, iar în sume intră ${whole(stats.withValue)}; restul: refuzate, expirate sau fără valoare confirmată.`)
        : `${listed}.`
    lines.push([held, recordsWindow(stats)].filter((part) => part !== null).join(' '), '')
    // Said once: under the sums, or here when they could not be read.
    if (!oldPortalSaid && stats.firstMonth && stats.lastMonth && holdsOldPortal(stats.firstMonth, stats.lastMonth)) lines.push(oldPortalText(), '')
  }
  if (direct.topAuthorities.length > 0) {
    lines.push(
      `| ${t._(msg`Cumpărător`)} | CUI | ${t._(msg`Valoare`)} | ${t._(msg`Înregistrări`)} |`,
      '|---|---|---:|---:|',
      ...direct.topAuthorities.map((row) => `| ${mdText(row.name ?? '—')} | ${cell(row.cui ?? '—')} | ${cell(lei(row.amountRon))} | ${whole(row.count)} |`),
      '',
    )
  }
  lines.push(...newest(direct.recent))
  return lines
}
