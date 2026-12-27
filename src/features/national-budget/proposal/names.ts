import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { BudgetLine } from './api/proposal'

// Short labels only. The line and its PDF keep the official scope.
const domains: Record<string, MessageDescriptor> = {
  '51': msg`Autorități și acțiuni externe`,
  '53': msg`Cercetare fundamentală și dezvoltare`,
  '54': msg`Alte servicii publice generale`,
  '55': msg`Datorie publică și împrumuturi`,
  '56': msg`Transferuri între administrații`,
  '60': msg`Apărare`,
  '61': msg`Ordine publică și siguranță`,
  '65': msg`Învățământ`,
  '66': msg`Sănătate`,
  '67': msg`Cultură, recreere și religie`,
  '68': msg`Asistență și asigurări sociale`,
  '70': msg`Locuințe și dezvoltare publică`,
  '74': msg`Protecția mediului`,
  '80': msg`Acțiuni economice generale`,
  '81': msg`Combustibili și energie`,
  '82': msg`Industrie și construcții`,
  '83': msg`Agricultură, păduri și pescuit`,
  '84': msg`Transporturi`,
  '85': msg`Comunicații`,
  '86': msg`Cercetare economică`,
  '87': msg`Alte acțiuni economice`,
}
const institutions: Record<string, MessageDescriptor> = {
  '01': msg`Administrația Prezidențială`,
  '02': msg`Senatul`,
  '03': msg`Camera Deputaților`,
  '04': msg`Înalta Curte de Casație și Justiție`,
  '05': msg`Curtea Constituțională`,
  '06': msg`Consiliul Legislativ`,
  '07': msg`Curtea de Conturi`,
  '08': msg`Consiliul Concurenței`,
  '09': msg`Avocatul Poporului`,
  '10': msg`Arhivele Securității · CNSAS`,
  '11': msg`Consiliul Audiovizualului · CNA`,
  '13': msg`Secretariatul General al Guvernului`,
  '14': msg`Ministerul Afacerilor Externe`,
  '15': msg`Ministerul Dezvoltării`,
  '16': msg`Ministerul Finanțelor`,
  '17': msg`Ministerul Justiției`,
  '18': msg`Ministerul Apărării`,
  '19': msg`Ministerul Afacerilor Interne`,
  '20': msg`Ministerul Muncii`,
  '22': msg`Ministerul Agriculturii`,
  '23': msg`Ministerul Mediului`,
  '24': msg`Ministerul Transporturilor`,
  '25': msg`Ministerul Educației`,
  '26': msg`Ministerul Sănătății`,
  '27': msg`Ministerul Culturii`,
  '29': msg`Ministerul Public`,
  '30': msg`Agenția Națională de Integritate`,
  '31': msg`Serviciul Român de Informații`,
  '32': msg`Serviciul de Informații Externe`,
  '33': msg`Serviciul de Protecție și Pază`,
  '34': msg`Telecomunicații speciale · STS`,
  '35': msg`Ministerul Economiei`,
  '36': msg`Ministerul Energiei`,
  '37': msg`Academia Română`,
  '38': msg`Siguranța alimentelor · ANSVSA`,
  '39': msg`Secretariatul pentru revoluționari`,
  '40': msg`Rezervele de stat · ANRSPS`,
  '41': msg`Informații secrete de stat · ORNISS`,
  '42': msg`Combaterea discriminării · CNCD`,
  '43': msg`AGERPRES`,
  '44': msg`Institutul Cultural Român`,
  '45': msg`Radio România`,
  '46': msg`Televiziunea Română`,
  '47': msg`Consiliul Superior al Magistraturii`,
  '48': msg`Autoritatea Electorală Permanentă`,
  '49': msg`Secretariatul de Stat pentru Culte`,
  '50': msg`Protecția datelor · ANSPDCP`,
  '51': msg`Consiliul Economic și Social`,
  '52': msg`Soluționarea contestațiilor · CNSC`,
  '53': msg`Administrarea activelor statului`,
  '54': msg`Investiții și proiecte europene`,
  '55': msg`Restituirea proprietăților · ANRP`,
  '56': msg`Academia Oamenilor de Știință`,
  '58': msg`Consiliul de monitorizare`,
  '65': msg`Finanțe · Acțiuni generale`,
}
const chapters: Record<string, MessageDescriptor> = {
  '51': msg`Autorități publice și acțiuni externe`,
  '53': msg`Cercetare fundamentală și cercetare-dezvoltare`,
  '54': msg`Alte servicii publice generale`,
  '55': msg`Tranzacții privind datoria publică și împrumuturi`,
  '56': msg`Transferuri generale între niveluri ale administrației`,
  '60': msg`Apărare`,
  '61': msg`Ordine publică și siguranță națională`,
  '65': msg`Învățământ`,
  '66': msg`Sănătate`,
  '67': msg`Cultură, recreere și religie`,
  '68': msg`Asigurări și asistență socială`,
  '70': msg`Locuințe, servicii și dezvoltare publică`,
  '74': msg`Protecția mediului`,
  '80': msg`Acțiuni generale economice, comerciale și de muncă`,
  '81': msg`Combustibili și energie`,
  '82': msg`Industria extractivă, prelucrătoare și construcții`,
  '83': msg`Agricultură, silvicultură, piscicultură și vânătoare`,
  '84': msg`Transporturi`,
  '85': msg`Comunicații`,
  '86': msg`Cercetare și dezvoltare în domeniul economic`,
  '87': msg`Alte acțiuni economice`,
}

const keywords: Record<string, string> = {
  d65: 'școală școli educație elevi liceu universitate burse grădiniță schools students scholarships',
  i25: 'MEC școală școli elevi liceu burse universitate schools',
  d60: 'armată militară militari army military apărare națională',
  i18: 'MApN armată militară militari army military',
  d66: 'spital spitale doctor medicină sănătate medici hospitals health',
  i26: 'MS spital spitale doctor medicină medici hospitals',
  d68: 'pensii pensie ajutoare familie copii asigurări pensions welfare',
  i20: 'MMFTSS pensii pensie ajutoare copii pensions',
  d84: 'drumuri autostrăzi căi ferate trenuri infrastructură trains motorway rail',
  i24: 'MTI drumuri autostrăzi căi ferate trenuri trains motorway rail',
  d55: 'dobânzi dobânda datorie datorii interest debt',
  d61: 'poliție pompieri siguranță justiție police',
  i19: 'MAI poliție poliția pompieri police',
  d51: 'administrație parlament externe contribuție buget UE cofinanțare fonduri europene EU funds',
  i02: 'parlament',
  i03: 'parlament',
  d56: 'bugete transferuri bani administrație',
  d83: 'ferme fermieri agricultură',
  d67: 'sport recreere biserică culte',
  i04: 'ICCJ',
  i05: 'CCR',
  i13: 'SGG',
  i14: 'MAE',
  i15: 'MDLPA',
  i16: 'MF MFP',
  i17: 'MJ',
  i22: 'MADR',
  i23: 'MMAP',
  i30: 'ANI',
  i31: 'SRI',
  i32: 'SIE',
  i33: 'SPP',
  i35: 'MEDAT',
  i39: 'SSR',
  i44: 'ICR',
  i45: 'SRR',
  i46: 'TVR SRTV',
  i47: 'CSM',
  i48: 'AEP',
  i49: 'SSC',
  i51: 'CES',
  i53: 'AAAS',
  i54: 'MIPE',
  i56: 'AOSR',
  i65: 'MFP MF Ministerul Finanțelor datorie dobânzi contribuție buget UE cofinanțare fonduri europene EU funds',
}

export function label(line: BudgetLine) {
  return i18n._((line.kind === 'domain' ? domains : institutions)[line.code])
}

export function title(line: BudgetLine) {
  return line.kind === 'domain' ? i18n._(chapters[line.code]) : line.name
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function searchText(line: BudgetLine) {
  return fold([line.code, title(line), label(line), line.name, keywords[line.id] ?? ''].join(' '))
}

export function matches(line: BudgetLine, query: string) {
  if (!query.trim()) return true
  const text = searchText(line)
  return fold(query)
    .split(/\s+/)
    .every((word) => text.includes(word))
}

// A whole acronym (ANI, SIE) wins over a substring (bani, pensie).
// Keep the chart order for equally good matches.
export function rankedMatches(lines: readonly BudgetLine[], query: string) {
  const terms = fold(query).split(/\s+/)
  return lines
    .flatMap((line) => {
      const text = searchText(line)
      if (!terms.every((term) => text.includes(term))) return []
      const words = text.split(/[^\p{L}\p{N}]+/u)
      const score = terms.reduce((sum, term) => sum + (words.includes(term) ? 2 : words.some((w) => w.startsWith(term)) ? 1 : 0), 0)
      return [{ line, score }]
    })
    .sort((a, b) => b.score - a.score)
    .map((result) => result.line)
}
