import { describe, expect, it } from 'vitest'
import { billSubjects } from './bill-subject'

const plain = (text: string | undefined) => text?.replace(/\u00a0/gu, ' ')
const fullest = (title: string) => plain(billSubjects(title)[0])
const shortest = (title: string) => plain([...billSubjects(title)].pop())

describe('billSubjects: what a bill is about, in the words of its title', () => {
  it('leaves out what every title begins with, and writes the letters and the acts as people do', () => {
    expect(fullest('Proiect de Lege privind aprobarea Ordonanţei de urgenţă a Guvernului nr.43/2024 pentru modificarea şi completarea unor acte normative')).toBe('Aprobarea OUG 43/2024 pentru modificarea și completarea unor acte normative')
    expect(fullest('Propunere legislativă pentru modificarea și completarea Legii nr.196/2003 privind prevenirea și combaterea pornografiei')).toBe('Modificarea și completarea Legii 196/2003 privind prevenirea și combaterea pornografiei')
    expect(fullest('Proiectul Legii asistenţei sociale')).toBe('Legea asistenței sociale')
    expect(fullest('Propunere legislativă de modificare şi completare a Legii educaţiei nr.1 din 5 ianuarie 2011.')).toMatch(/^Modificarea și completarea Legii educației nr\. 1 din 5 ianuarie 2011$/u)
  })

  it('mends what the source mistypes in an act\'s name and in its quotes', () => {
    expect(fullest('Proiect de Lege pentru completarea art.6 din Ordonanţa de urgenţă Guvernului nr.84/2003')).toBe('Completarea art. 6 din OUG 84/2003')
    expect(fullest('Proiect de Lege privind instituirea zilei de 26 septembrie ca ,,Ziua Exemplelor"')).toBe('Instituirea zilei de 26 septembrie ca „Ziua Exemplelor”')
    expect(fullest('Lege pentru completarea Legii exemplelor naţionalenr.1/2011')).toBe('Completarea Legii exemplelor naționale nr. 1/2011')
    for (const number of ['nr. 134/ 2010', 'nr.134 /2010', 'nr. 134 / 2010']) expect(fullest(`Lege pentru completarea Legii ${number} privind exemplele`), number).toBe('Completarea Legii 134/2010 privind exemplele')
  })

  it('says each time a little less: the articles, the completing, the number of a law with a name', () => {
    expect(billSubjects('Propunere legislativă pentru modificarea şi completarea art.25 alin.(2) din Legea nr.227/2015 privind Codul fiscal').map(plain)).toEqual([
      'Modificarea și completarea art. 25 alin. (2) din Legea 227/2015 privind Codul fiscal',
      'Modificarea și completarea Legii 227/2015 privind Codul fiscal',
      'Modificarea Legii 227/2015 privind Codul fiscal',
      'Modificarea Legii privind Codul fiscal',
    ])
  })

  it('never makes of a part of an act the whole: to repeal, to suspend or to prolong an article is not to do it to its act', () => {
    const last = (title: string) => plain([...billSubjects(title)].pop())
    expect(billSubjects('Propunere legislativă pentru abrogarea art.35 lit.e) din Legea apărării naţionale a României nr.45/1994').map(plain)).toEqual([
      'Abrogarea art. 35 lit. e) din Legea apărării naționale a României nr. 45/1994',
      'Abrogarea unor prevederi din Legea apărării naționale a României nr. 45/1994',
      'Abrogarea unor prevederi din Legea apărării naționale a României',
    ])
    expect(last('Proiect de Lege pentru suspendarea aplicării art.5 din Legea nr.1/2011')).toBe('Suspendarea aplicării unor prevederi din Legea 1/2011')
    expect(last('Proiect de Lege pentru prorogarea art.5 alin.(1) din OUG nr.1/2011')).toBe('Prorogarea unor prevederi din OUG 1/2011')
    expect(last('Propunere legislativă pentru modificarea şi abrogarea unor articole din Legea nr.1/2011')).toBe('Modificarea și abrogarea unor prevederi din Legea 1/2011')
    expect(last('Propunere legislativă pentru modificarea şi abrogarea unor prevederi din Legea nr.1/2011')).toBe('Modificarea și abrogarea unor prevederi din Legea 1/2011')
    expect(last('Propunere legislativă pentru abrogarea Legii nr.1/2011')).toBe('Abrogarea Legii 1/2011')
  })

  it('leaves the articles in where the words between hold another verb or another act', () => {
    const all = (title: string) => billSubjects(title).map(plain)
    const never = (title: string, wrong: RegExp) => { for (const subject of all(title)) expect(subject).not.toMatch(wrong) }
    // Two acts: the pensions' provisions are not those of the law that follows.
    expect(all('Proiect de Lege pentru abrogarea unor prevederi din domeniul pensiilor de serviciu, pentru modificarea art.1 din Legea nr.1/1991 privind acordarea de indemnizaţii')).toEqual([
      'Abrogarea unor prevederi din domeniul pensiilor de serviciu, modificarea art. 1 din Legea 1/1991 privind acordarea de indemnizații',
      'Abrogarea unor prevederi din domeniul pensiilor de serviciu, modificarea Legii 1/1991 privind acordarea de indemnizații',
      'Abrogarea unor prevederi din domeniul pensiilor de serviciu, pentru modificarea Legii privind acordarea de indemnizații',
      'Abrogarea unor prevederi din domeniul pensiilor de serviciu…',
    ])
    never('Propunere legislativă pentru modificarea art.60 precum şi completarea LEGII nr.286/2009 privind Codul Penal, precum şi modificarea art.583 din Legea 135/2010 privind Codul de procedură penală', /^Modificarea Legii 135/u)
    never('Propunere legislativă pentru modificarea Articolului unic al Legii nr.376/2007 pentru modificarea alin.(2) al art.1 din OUG nr.9/2005', /^Modificarea OUG/u)
    never('Propunere legislativă pentru modificarea art.5 al Legii nr.1/2001 şi a art.7 din Legea nr.2/2002 privind exemplele', /^Modificarea Legii 2/u)
    // To suspend an ordinance in part is more than to complete it.
    for (const subject of all('Proiect de Lege pentru completarea art.2 şi suspendarea aplicării unor dispoziţii din Ordonanţa de urgenţă a Guvernului nr.28/1999 privind obligaţia operatorilor')) expect(subject).toMatch(/^Completarea art\. 2 și suspendarea aplicării unor (?:dispoziții|prevederi) din OUG 28\/1999/u)
  })

  it('leaves an ordinance its official name, and says of it what the adopted text says', () => {
    const title = 'Proiect de Lege privind aprobarea Ordonanţei de urgenţă a Guvernului nr.97/2007 pentru modificarea şi completarea Legii nr.61/1993 privind alocaţia de stat pentru copii'
    for (const subject of billSubjects(title)) expect(plain(subject)).toMatch(/^Aprobarea OUG 97\/2007 pentru modificarea și completarea Legii/u)
    expect(plain(billSubjects(title, 'approves')[0])).toBe('Aprobarea OUG 97/2007 pentru modificarea și completarea Legii 61/1993 privind alocația de stat pentru copii')
    for (const subject of billSubjects(title, 'rejects')) expect(plain(subject)).toMatch(/^Respingerea OUG 97\/2007 pentru/u)
    expect(plain(billSubjects(title.replace('aprobarea', 'respingerea'), 'approves')[0])).toMatch(/^Aprobarea OUG/u)
    expect(billSubjects('Proiectul Legii aprobarea Ordonanţei Guvernului nr.3/2022', 'rejects')).toEqual([])
  })

  it('leaves no „pentru" over from the one a title begins with', () => {
    expect(fullest('Propunere legislativă pentru desfiinţarea Academiei Exemplelor şi pentru abrogarea Legii nr.264/2004')).toBe('Desființarea Academiei Exemplelor și abrogarea Legii 264/2004')
    expect(fullest('Proiect de Lege pentru completarea Legii nr.1/2001, pentru modificarea Legii nr.2/2002, precum şi pentru stabilirea unor măsuri')).toBe('Completarea Legii 1/2001, pentru modificarea Legii 2/2002, precum și pentru stabilirea unor măsuri')
    // Not after an act: what follows may be a second thing the bill does, or the name of that act, and „pentru" leaves both open.
    expect(fullest('Propunere legislativă privind modificarea Legii nr.343/2006, pentru modificarea şi completarea Legii nr.571/2003')).toBe('Modificarea Legii 343/2006, pentru modificarea și completarea Legii 571/2003')
    expect(fullest('Proiect de Lege privind modificarea Legii nr.115/2015 pentru alegerea autorităţilor publice locale, pentru modificarea Legii nr.393/2004')).toBe('Modificarea Legii 115/2015 pentru alegerea autorităților publice locale, pentru modificarea Legii 393/2004')
    expect(fullest('Propunere legislativă pentru completarea Legii nr.208/2015 privind alegerea Senatului, precum şi pentru organizarea Autorităţii Exemplelor')).toBe('Completarea Legii 208/2015 privind alegerea Senatului, precum și pentru organizarea Autorității Exemplelor')
    // Where a longer one does not fit, it still ends before what was added.
    expect(shortest('Propunere legislativă pentru desfiinţarea Academiei Exemplelor şi pentru abrogarea Legii nr.264/2004')).toBe('Desființarea Academiei Exemplelor…')
    // Of another thing than an act of the title it says „pentru" as the title does; the name of an ordinance has its own.
    expect(fullest('Propunere legislativă privind recunoştinţa pentru elevi şi pentru copiii preşcolari')).toMatch(/pentru elevi și pentru copiii preșcolari$/u)
    expect(fullest('Proiect de Lege pentru aprobarea Ordonanţei Guvernului nr.1/2020 pentru modificarea Legii nr.2/2002 şi pentru abrogarea Legii nr.3/2003')).toBe('Aprobarea OG 1/2020 pentru modificarea Legii 2/2002 și pentru abrogarea Legii 3/2003')
  })

  it('ends with the first whole thought, before what is added to it or how long it holds', () => {
    expect(shortest('Proiect de Lege pentru modificarea Ordonanţei de urgenţă a Guvernului nr.6/2025 privind măsurile aplicabile clienţilor finali din piaţa de energie electrică în perioada 1 aprilie 2025 - 30 iunie 2025, precum şi pentru modificarea unor acte normative')).toBe(
      'Modificarea OUG 6/2025 privind măsurile aplicabile clienților finali din piața de energie electrică…',
    )
    expect(shortest('Propunere legislativă privind sprijinirea elevilor din mediul rural, respectiv a familiilor acestora')).toBe('Sprijinirea elevilor din mediul rural…')
    // A thought of two words says too little to end with.
    expect(shortest('Propunere legislativă privind plata pensiilor, precum şi a altor drepturi')).toBe('Plata pensiilor, precum și a altor drepturi')
    // A list of nouns is one thought.
    expect(shortest('Propunere legislativă privind înfiinţarea, organizarea şi funcţionarea Agenţiei Exemplelor')).toBe('Înființarea, organizarea și funcționarea Agenției Exemplelor')
  })

  it('cuts as late as it can: each whole thought is a length of its own, the longest first', () => {
    const cuts = billSubjects('Propunere legislativă privind regimul juridic aplicabil plantelor, substanţelor şi preparatelor, precum şi pentru stabilirea unor măsuri de sprijin').map(plain).filter((text) => text!.endsWith('…'))
    expect(cuts).toEqual(['Regimul juridic aplicabil plantelor, substanțelor și preparatelor…', 'Regimul juridic aplicabil plantelor…'])
    // Where an act was printed or signed is no thought of its own.
    const formula = billSubjects('Propunere legislativă pentru modificarea Legii audiovizualului nr.504/2002, publicată în Monitorul Oficial al României, Partea I, nr.534/2002, precum şi pentru stabilirea unor măsuri').map(plain)
    expect(formula.filter((text) => text!.endsWith('…'))).toEqual(['Modificarea Legii audiovizualului…'])
    // An agreement is what it is on, not where it was signed.
    const signed = 'Proiect de Lege pentru ratificarea Amendamentului semnat la Bucureşti, la 11 iulie 2008, la Acordul privind cooperarea, semnat la Bucureşti, la 24 octombrie 1998'
    expect(billSubjects(signed).filter((text) => text.endsWith('…'))).toEqual([])
    // Nor are articles without their act.
    expect(billSubjects('Proiect de Lege privind modificarea art.5 alin.(1) literele d), i), j) a Legii nr.341/2004').filter((text) => text.endsWith('…'))).toEqual([])
  })

  it('keeps an act with its number and an article with its own', () => {
    expect(billSubjects('Propunere legislativă pentru modificarea art.7 alin.(1) lit.j) din Legea poliţiei locale nr.155/2010')[0]).toBe('Modificarea art.\u00a07 alin.\u00a0(1) lit.\u00a0j) din Legea poliției locale nr.\u00a0155/2010')
    expect(billSubjects('Proiect de Lege privind aprobarea Ordonanţei Guvernului nr.20/2025 pentru modificarea Legii nr.227/2015')[0]).toBe('Aprobarea OG\u00a020/2025 pentru modificarea Legii\u00a0227/2015')
  })

  it('begins with a word it knows in its right form, else is the official title', () => {
    expect(fullest('Propunere legislativă de modificare şi completare a Legii nr.1/2011')).toBe('Modificarea și completarea Legii 1/2011')
    expect(fullest('LEGE pentru completarea Legii societăţilor nr.31/1990')).toBe('Completarea Legii societăților nr. 31/1990')
    expect(fullest('Proiectul Legii de modificare a Legii nr.33/2007')).toBe('Modificarea Legii 33/2007')
    for (const [title, official] of [
      ['Proiectul Legii modificarea Legii nr.189/2003 privind asistenţa judiciară', 'Proiectul Legii modificarea Legii 189/2003 privind asistența judiciară'],
      ['Proiectul Legii entru modificarea art.8 din Legea nr.152/1998', 'Proiectul Legii entru modificarea art. 8 din Legea 152/1998'],
      ['Propunere legislativă legislativă privind graţierea unor pedepse', 'Propunere legislativă legislativă privind grațierea unor pedepse'],
      ['Propunere legislativă de completarea şi modificare a alineatului 5', 'Propunere legislativă de completarea și modificare a alineatului 5'],
      ['Propunere legislativă', 'Propunere legislativă'],
    ] as const) expect(billSubjects(title).map(plain), title).toEqual([official])
    expect(billSubjects('Codul exemplelor')).toEqual(['Codul exemplelor'])
  })
})
