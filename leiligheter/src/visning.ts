import { sammeBygg } from './avstand'
import { formaterTall } from './format'
import type { Leilighet, Par, Parkering, Sortering } from './typer'

/** All tekst fra annonser må gjennom denne før den settes inn som HTML. */
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const kroner = (n: number | null) => (n === null ? 'Ukjent' : `${formaterTall(n)} kr`)

/** Er ett av tallene ukjent, er summen også ukjent. */
const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
export const samletPris = (p: Par) => sum(p.stor.totalpris, p.liten.totalpris)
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
