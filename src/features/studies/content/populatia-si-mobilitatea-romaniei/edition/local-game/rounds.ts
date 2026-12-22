import { change, count, delta, find, places, totals, type Territory } from './territory'

export interface Round {
  readonly topic: string
  readonly people?: number
  readonly illustration?: 'housing'
  readonly question: string
  readonly hint: string
  readonly source: string
  readonly sourceId: 'R21' | 'R11' | 'POP107D' | 'FOM104D' | 'LOC101B'
  readonly explanation: string
  readonly result: string
  readonly bars: readonly (readonly [string, number])[]
  readonly input:
    | { readonly kind: 'choice' | 'duel'; readonly options: string[]; readonly correct: string }
    | { readonly kind: 'estimate'; readonly base: number; readonly correct: number; readonly min: number; readonly max: number }
}

export function isCorrect(round: Round, answer: string) {
  const input = round.input
  return input.kind === 'estimate' ? Math.abs(Number(answer) * 10 - Math.round(input.correct * 10)) <= 30 : answer === input.correct
}

// Distractors are choices only. The reveal always uses the observed counts.
function choices(correct: number, alternatives: number[], seed: number): Round['input'] {
  const options = [...new Set([correct, ...alternatives, Math.round(correct * 1.35), Math.round(correct * 0.72)])].slice(0, 3)
  options.unshift(...options.splice(seed % 3))
  return { kind: 'choice', correct: count(correct), options: options.map(count) }
}

function housingContext({ country, choice, metro, data }: Territory) {
  if (country || metro) return 'Totalul include și locuințele neocupate. Din el nu aflăm câte familii trăiesc aici.'
  const peers = choice ? places.filter((x) => x.county === choice.county) : Object.values(totals)
  if (peers.length === 1) return 'Bucureștiul apare ca un singur municipiu, cu locuințele din toate cele șase sectoare.'
  const higher = peers.filter((x) => x.homes > data.homes).length
  const scope = choice ? 'în județul ' + choice.county : 'între cele 41 de județe și București'
  return 'Locul ' + (higher + 1) + ' din ' + peers.length + ' ' + scope + ' după numărul de locuințe. Sunt incluse și locuințele neocupate.'
}

function quantity(n: number, noun: string) {
  return count(n) + (n % 100 >= 1 && n % 100 < 20 ? ' ' : ' de ') + noun
}

export function roundsFor(area: Territory, replay: number): Round[] {
  const { data, rows, country, choice, items } = area
  const { p11, p21, d21, d26, homes, work } = data
  const seed = p21 + replay
  const census = 'INS · Recensământul 2021'
  let first: Round
  if (!choice && rows.length > 1) {
    const rural = rows.filter((r) => r.kind === 'comună').reduce((n, r) => n + r.p21, 0)
    const share = Math.round((rural / p21) * 100)
    first = {
      people: share,
      topic: 'În comune',
      question: 'Din 100 de locuitori, cam câți trăiau în comune în 2021?',
      hint: rural * 2 > p21 ? 'Mai mult de jumătate locuiau în comune.' : 'Cel puțin jumătate locuiau în orașe și municipii.',
      result: 'Aproximativ ' + share + ' din 100',
      explanation: 'Populația rurală include și locuitorii comunelor de la marginea marilor orașe.',
      bars: [
        ['Comune', rural],
        ['Orașe și municipii', p21 - rural],
      ],
      source: census,
      sourceId: 'R21',
      input: choices(share, country ? [79, 33] : [share < 65 ? share + 21 : share - 32, share < 25 ? share + 42 : share - 18], seed),
    }
  } else {
    first = {
      topic: 'Rezidenți în 2021',
      question: `Câți oameni locuiau în ${area.name} la recensământul din 2021?`,
      hint:
        'În 2011 erau ' +
        quantity(p11, 'locuitori') +
        '. Între recensăminte, ' +
        (p21 === p11 ? 'numărul a rămas același.' : p21 > p11 ? 'populația a crescut.' : 'populația a scăzut.'),
      result: quantity(p21, 'locuitori'),
      explanation: 'Recensământul numără oamenii acolo unde locuiesc de obicei, chiar dacă au altă adresă în buletin.',
      bars: [],
      source: census,
      sourceId: 'R21',
      input: choices(p21, [p11, d21], seed),
    }
  }
  // With only one neighbour, compare it with the selected place. The
  // Bucharest county equivalent contains a single unit, so use its neighbours.
  const pool = items.length > 1 ? items : choice ? [choice, ...items] : rows[0].near.map((id) => find(id))
  const a = pool[(seed * 7) % pool.length]
  const candidates = pool.filter((x) => x.p21 !== a.p21 && x.name !== a.name).sort((x, y) => Math.abs(x.p21 - a.p21) - Math.abs(y.p21 - a.p21))
  const b = candidates[(seed + 1) % Math.min(5, candidates.length)]
  const pair = seed % 2 ? [a, b] : [b, a]
  const larger = a.p21 > b.p21 ? a : b
  const diff = Number(delta(p11, p21).toFixed(1))
  const direction = d26 === d21 ? 'A rămas la fel' : d26 > d21 ? 'A crescut' : 'A scăzut'
  return [
    first,
    {
      topic: 'Mai mulți locuitori',
      question:
        country && !pair.some((x) => x.name === 'București')
          ? 'Care județ avea mai mulți locuitori în 2021?'
          : choice && items.length > 1
            ? 'Care dintre vecini avea mai mulți locuitori în 2021?'
            : 'Unde locuiau mai mulți oameni în 2021?',
      hint: 'În 2011, ' + a.name + ' avea ' + quantity(a.p11, 'locuitori') + ', iar ' + b.name + ' avea ' + count(b.p11) + '.',
      result: larger.name,
      explanation: 'Diferența a fost de ' + quantity(Math.abs(a.p21 - b.p21), Math.abs(a.p21 - b.p21) === 1 ? 'persoană' : 'persoane') + '.',
      bars: pair.map((x) => [x.name, x.p21] as const),
      source: census,
      sourceId: 'R21',
      input: { kind: 'duel', options: pair.map((x) => x.name), correct: larger.name },
    },
    {
      topic: 'Evoluție 2011–2021',
      question: 'Cu cât s-a schimbat populația între recensămintele din 2011 și 2021?',
      hint: 'În 2011 erau ' + quantity(p11, 'locuitori') + ', iar în 2021 erau ' + count(p21) + '.',
      result: change(diff),
      explanation:
        p21 === p11
          ? 'Ambele recensăminte au înregistrat același număr de locuitori.'
          : 'În 2021 erau cu ' +
            quantity(Math.abs(p21 - p11), Math.abs(p21 - p11) === 1 ? 'locuitor' : 'locuitori') +
            ' ' +
            (p21 > p11 ? 'mai mulți' : 'mai puțini') +
            ' decât în 2011.',
      bars: [
        ['2011', p11],
        ['2021', p21],
      ],
      source: 'INS · Recensămintele 2011 și 2021',
      sourceId: 'R11',
      input: { kind: 'estimate', base: p11, correct: diff, min: diff < -50 ? -100 : -50, max: diff > 100 ? 250 : diff > 50 ? 100 : 50 },
    },
    {
      topic: 'Populația după domiciliu',
      question: 'Cum s-a schimbat populația după domiciliu între 1 ianuarie 2021 și 1 ianuarie 2026?',
      hint: 'Compară cele două valori. În 2021 erau ' + quantity(d21, 'persoane') + ' cu domiciliul aici, iar în 2026 erau ' + count(d26) + '.',
      result: direction,
      explanation: 'Adresa din acte poate fi diferită de cea la care locuiești.',
      bars: [
        ['2021', d21],
        ['2026', d26],
      ],
      source: 'INS · POP107D',
      sourceId: 'POP107D',
      input: { kind: 'choice', options: ['A crescut', 'A scăzut', 'A rămas la fel'], correct: direction },
    },
    replay % 2
      ? {
          topic: 'Salariați în 2024',
          question: 'Care era numărul mediu de salariați în 2024?',
          hint:
            'Compară cu populația de la recensământ. La fiecare 100 de rezidenți din 2021 reveneau aproximativ ' +
            count(Math.round((100 * work) / p21)) +
            ' salariați în 2024.',
          result: quantity(work, work === 1 ? 'salariat' : 'salariați'),
          explanation:
            'Salariații sunt numărați la locul raportat al activității. Un navetist poate locui într-o comună și lucra în orașul vecin.',
          bars: [],
          source: 'INS · FOM104D',
          sourceId: 'FOM104D',
          input: choices(work, [Math.max(0, work - Math.ceil(work * 0.32)), work + Math.ceil(work * 0.35)], seed + 1),
        }
      : {
          topic: 'Locuințe în 2025',
          illustration: 'housing',
          question: 'Câte locuințe existau la sfârșitul anului 2025?',
          hint:
            'Numărul de locuințe este ' +
            (homes > work ? 'mai mare decât' : homes === work ? 'egal cu' : 'mai mic decât') +
            ' numărul mediu de salariați din 2024 (' +
            count(work) +
            ').',
          result: quantity(homes, 'locuințe'),
          explanation: housingContext(area),
          bars: [],
          source: 'INS · LOC101B · FOM104D',
          sourceId: 'LOC101B',
          input: choices(homes, [work, Math.round(homes * (seed % 2 ? 1.24 : 0.71))], seed + 1),
        },
  ]
}
