import { BUSSVALG } from './buss'
import { startverdier } from './startverdier'
import type { Filter, Omraade, ParkeringKrav, Sortering, Tilstand, Type } from './typer'

const NOKKEL = 'leiligheter.filtre'
const KRAV: ParkeringKrav[] = ['alle', 'har_eller_kan_kjopes', 'maa_ha']
const SORTERING: Sortering[] = ['pris', 'avstand', 'maaned']

const omraadeTilTekst = (o: Omraade) => `${o.fra ?? ''}-${o.til ?? ''}`

function lesOmraade(tekst: string | null, ellers: Omraade): Omraade {
  const treff = /^(\d{0,9})-(\d{0,9})$/.exec(tekst ?? '')
  if (!treff) return ellers
  const tall = (s: string | undefined) => (s ? Number(s) : null)
  return { fra: tall(treff[1]), til: tall(treff[2]) }
}

const lesAv = <T extends string>(tekst: string | null, lovlige: T[], ellers: T): T =>
  lovlige.includes(tekst as T) ? (tekst as T) : ellers

const lesBryter = (tekst: string | null, ellers: boolean): boolean =>
  tekst === '1' ? true : tekst === '0' ? false : ellers

export function tilParametre(t: Tilstand): URLSearchParams {
  const p = new URLSearchParams()
  for (const type of ['stor', 'liten'] as const) {
    const f = t[type]
    p.set(`${type}_m2`, omraadeTilTekst(f.kvm))
    p.set(`${type}_soverom`, String(f.minSoverom))
    p.set(`${type}_pris`, omraadeTilTekst(f.pris))
    p.set(`${type}_parkering`, f.parkering)
    if (f.maksBuss !== null) p.set(`${type}_buss`, String(f.maksBuss))
    p.set(`${type}_ukjent`, f.visUkjentParkering ? '1' : '0')
  }
  p.set('avstand', String(t.maksAvstand))
  p.set('uten_par', t.visUtenPar ? '1' : '0')
  p.set('sorter', t.sortering)
  return p
}

/** Ugyldige eller manglende verdier blir startverdien. */
export function fraParametre(p: URLSearchParams): Tilstand {
  const start = startverdier()
  const filter = (type: Type): Filter => {
    const s = start[type]
    const soverom = Number(p.get(`${type}_soverom`))
    return {
      kvm: lesOmraade(p.get(`${type}_m2`), s.kvm),
      minSoverom: [1, 2, 3, 4].includes(soverom) ? soverom : s.minSoverom,
      pris: lesOmraade(p.get(`${type}_pris`), s.pris),
      parkering: lesAv(p.get(`${type}_parkering`), KRAV, s.parkering),
      maksBuss: BUSSVALG.find((m) => String(m) === p.get(`${type}_buss`)) ?? s.maksBuss,
      visUkjentParkering: lesBryter(p.get(`${type}_ukjent`), s.visUkjentParkering),
    }
  }
  const avstand = p.get('avstand')
  return {
    stor: filter('stor'),
    liten: filter('liten'),
    maksAvstand: avstand && /^\d+$/.test(avstand) ? Math.min(1000, Number(avstand)) : start.maksAvstand,
    visUtenPar: lesBryter(p.get('uten_par'), start.visUtenPar),
    sortering: lesAv(p.get('sorter'), SORTERING, start.sortering),
  }
}

/** Filtre i adressen går foran dem som er husket fra sist. */
export function hentTilstand(): Tilstand {
  const adresse = new URLSearchParams(location.search)
  if ([...tilParametre(startverdier()).keys()].some((k) => adresse.has(k))) return fraParametre(adresse)
  try {
    return fraParametre(new URLSearchParams(localStorage.getItem(NOKKEL) ?? ''))
  } catch {
    return startverdier()
  }
}

/** Lenken til den enkle visningen, med filtrene slik de er nå. */
export function enkelLenke(t: Tilstand): string {
  const p = tilParametre(t)
  p.set('visning', 'enkel')
  return `${location.origin}${location.pathname}?${p}`
}

export const erEnkel = () => new URLSearchParams(location.search).get('visning') === 'enkel'

export function lagreTilstand(t: Tilstand) {
  const tekst = tilParametre(t).toString()
  history.replaceState(null, '', `${location.pathname}?${tekst}`)
  try {
    localStorage.setItem(NOKKEL, tekst)
  } catch {
    // Privat nettlesing kan nekte lagring. Adressen har fortsatt filtrene.
  }
}
