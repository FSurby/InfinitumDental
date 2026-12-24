import type { Leilighet } from './typer'

const JORDRADIUS = 6_371_008.8
const rad = (grader: number) => (grader * Math.PI) / 180

export interface Punkt {
  lat: number
  lon: number
}

/** Avstand i meter i luftlinje (haversine). */
export function luftlinje(a: Punkt, b: Punkt): number {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * JORDRADIUS * Math.asin(Math.sqrt(h))
}

export function harPlassering<T extends Leilighet>(l: T): l is T & Punkt {
  return l.lat !== null && l.lon !== null
}

/**
 * Samme bygg: samme adressepunkt. Er plasseringen bare omtrentlig,
 * vet vi ikke om det er samme bygg, og da sier vi det heller ikke.
 */
export function sammeBygg(a: Leilighet, b: Leilighet): boolean {
  if (!harPlassering(a) || !harPlassering(b)) return false
  if (a.omtrentligPlassering || b.omtrentligPlassering) return false
  return luftlinje(a, b) < 1
}
