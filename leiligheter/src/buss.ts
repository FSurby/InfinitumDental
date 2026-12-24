import { harPlassering, luftlinje } from './avstand'
import data from './holdeplasser.json'
import type { Leilighet } from './typer'

/**
 * Holdeplasser med direktebuss både til Oslo og Lillestrøm: linje 100 og 110.
 * Plasseringen er fra OpenStreetMap, linjene er sjekket 24. desember 2026.
 * Holdeplasser vi ikke har fått bekreftet, for eksempel Rolvsrud, er utelatt.
 */
export interface Holdeplass {
  navn: string
  linjer: string[]
  /** [breddegrad, lengdegrad], ett punkt per kjøreretning. */
  punkter: number[][]
}

export const HOLDEPLASSER: Holdeplass[] = data

/** Grensene en kan velge mellom i filteret, i meter. */
export const BUSSVALG = [150, 200, 250, 300, 400, 500, 600, 800]

export interface BussTreff {
  holdeplass: Holdeplass
  /** Det nærmeste punktet på holdeplassen. */
  punkt: { lat: number; lon: number }
  /** Meter i luftlinje. */
  avstand: number
}

/** Lenger unna enn dette tar vi bare med den aller nærmeste. */
const LANGT = 800

/** Nærmeste holdeplass for hver linje, den nærmeste først. */
export function bussNaer(l: Leilighet): BussTreff[] {
  if (!harPlassering(l)) return []
  const treff = HOLDEPLASSER.map((holdeplass) =>
    holdeplass.punkter
      .map(([lat, lon]) => ({ lat: lat!, lon: lon! }))
      .map((punkt) => ({ holdeplass, punkt, avstand: luftlinje(l, punkt) }))
      .reduce((a, b) => (b.avstand < a.avstand ? b : a)),
  ).sort((a, b) => a.avstand - b.avstand)
  const sett = new Set<string>()
  return treff.filter((t, i) => {
    const ny = t.holdeplass.linjer.some((linje) => !sett.has(linje))
    for (const linje of t.holdeplass.linjer) sett.add(linje)
    return ny && (i === 0 || t.avstand <= LANGT)
  })
}

/**
 * Anslått gangtid. Gangveien er i snitt rundt 30 % lengre enn luftlinjen,
 * og rolig gange er 80 meter i minuttet (4,8 km/t).
 */
export const gangtid = (luftlinjeMeter: number) => Math.max(1, Math.ceil((luftlinjeMeter * 1.3) / 80))
