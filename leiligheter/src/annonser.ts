import type { Leilighet } from './typer'

/** «Bjarne Haugens gate 45 (H0301), 1473 Lørenskog» → «Bjarne Haugens gate 45» */
export const gateadresse = (adresse: string) =>
  adresse.replace(/\(.*?\)/g, '').split(',')[0]!.replace(/\s+/g, ' ').trim()

const lik = (adresse: string) => adresse.toLowerCase().replace(/\s+/g, ' ').trim()

export function finnkode(lenke: string): string | null {
  try {
    const u = new URL(lenke)
    if (u.protocol !== 'https:' || !/(^|\.)finn\.no$/.test(u.hostname)) return null
    return u.searchParams.get('finnkode') ?? /(\d{6,})\/?$/.exec(u.pathname)?.[1] ?? null
  } catch {
    return null
  }
}

/**
 * Finner annonser vi har fra før. Ett nybyggprosjekt har mange leiligheter med
 * samme FINN-kode, så når flere deler koden, må adressen også være lik.
 */
export function finnesFraFor(ny: Pick<Leilighet, 'adresse' | 'finn'>, alle: Leilighet[]): Leilighet | null {
  const kode = finnkode(ny.finn)
  if (!kode) return null
  const sammeKode = alle.filter((l) => finnkode(l.finn) === kode)
  const prosjekt = sammeKode.length > 1 || /\/project\//.test(ny.finn)
  if (!prosjekt) return sammeKode[0] ?? null
  return sammeKode.find((l) => lik(l.adresse) === lik(ny.adresse)) ?? null
}

/** Endringer gjort i nettleseren, lagt oppå filen. Er filen sjekket senere, vinner filen. */
export function slaaSammen(fil: Leilighet[], endret: Leilighet[]): Leilighet[] {
  const ut = new Map(fil.map((l) => [l.id, l]))
  for (const l of endret) {
    const fra = ut.get(l.id)
    if (!fra || fra.sistSjekket <= l.sistSjekket) ut.set(l.id, l)
  }
  return [...ut.values()].sort((a, b) => a.id - b.id)
}

/** Samme form som leiligheter.json: én annonse per linje. */
export const tilFil = (alle: Leilighet[]) => `[\n${alle.map((l) => `  ${JSON.stringify(l)}`).join(',\n')}\n]\n`

const NOKKEL = 'leiligheter.endringer'

export function hentEndringer(): Leilighet[] {
  try {
    const v = JSON.parse(localStorage.getItem(NOKKEL) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Kaster feil hvis nettleseren nekter å lagre, så brukeren får vite det. */
export function lagreEndring(l: Leilighet) {
  const andre = hentEndringer().filter((e) => e.id !== l.id)
  localStorage.setItem(NOKKEL, JSON.stringify([...andre, l]))
}

export const iDag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' }).format(new Date())
