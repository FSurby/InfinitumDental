import { sammeBygg } from './avstand'
import { formaterTall } from './format'
import type { Leilighet, Par, Parkering, Sortering } from './typer'

/** All tekst fra annonser må gjennom denne før den settes inn som HTML. */
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const kroner = (n: number | null) => (n === null ? 'Ukjent' : `${formaterTall(n)}\u00a0kr`)

/** Er ett av tallene ukjent, er summen også ukjent. */
const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
export const samletPris = (p: Par) => sum(p.stor.totalpris, p.liten.totalpris)

/** Det kjøperen må ha ved kjøpet: innskudd og omkostninger, uten fellesgjelden. */
export function vedKjop(l: Leilighet): number | null {
  // En selveier kjøpes i sin helhet, med mindre annonsen oppgir fellesgjeld.
  const gjeld = l.fellesgjeld ?? (l.eierform === 'selveier' ? 0 : null)
  return l.totalpris === null || gjeld === null ? null : l.totalpris - gjeld
}
export const samletVedKjop = (p: Par) => sum(vedKjop(p.stor), vedKjop(p.liten))
/** Tekst bare når beløpet er kjent og lavere enn samlet pris. */
export function samletVedKjopTekst(p: Par): string | null {
  const n = samletVedKjop(p)
  return n === null || n === samletPris(p) ? null : kroner(n)
}
export const samledeFelleskostnader = (p: Par) => sum(p.stor.felleskostnader, p.liten.felleskostnader)

export const parkeringTekst: Record<Parkering, string> = {
  ja: 'Har parkering',
  kan_kjopes: 'Parkering kan kjøpes',
  nei: 'Ikke parkering',
  ukjent: 'Parkering må avklares',
}

export function parAvstand({ stor, liten, avstand }: Par): string {
  if (sammeBygg(stor, liten)) return 'Samme bygg'
  const omtrentlig = stor.omtrentligPlassering || liten.omtrentligPlassering
  if (omtrentlig && avstand < 1) return 'Omtrent samme sted'
  return `${omtrentlig ? 'Ca. ' : ''}${formaterTall(Math.round(avstand))} meter`
}

export function gangrute(a: Leilighet, b: Leilighet): string {
  const p = new URLSearchParams({
    api: '1',
    origin: `${a.lat},${a.lon}`,
    destination: `${b.lat},${b.lon}`,
    travelmode: 'walking',
  })
  return `https://www.google.com/maps/dir/?${p}`
}

/** Bare lenker til finn.no slipper gjennom. */
export function finnLenke(l: Leilighet): string | null {
  try {
    const u = new URL(l.finn)
    return u.protocol === 'https:' && /(^|\.)finn\.no$/.test(u.hostname) ? u.href : null
  } catch {
    return null
  }
}

/** Ukjente verdier havner sist. */
export function sorter(par: Par[], etter: Sortering): Par[] {
  const verdi = (p: Par) =>
    (etter === 'pris' ? samletPris(p) : etter === 'avstand' ? p.avstand : samledeFelleskostnader(p)) ?? Infinity
  const mellom = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1)
  return [...par].sort(
    (a, b) =>
      mellom(verdi(a), verdi(b)) ||
      mellom(samletPris(a) ?? Infinity, samletPris(b) ?? Infinity) ||
      mellom(a.avstand, b.avstand),
  )
}

const datoformat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const dato = (iso: string) => datoformat.format(new Date(iso)).replaceAll(' ', '\u00a0')
