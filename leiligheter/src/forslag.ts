import { BUSSVALG } from './buss'
import { formaterTall } from './format'
import { beregn } from './par'
import type { Leilighet, Tilstand, Type } from './typer'

export interface Forslag {
  tekst: string
  /** Tilstanden slik den blir om forslaget følges. */
  tilstand: Tilstand
  antallPar: number
}

interface Trinn {
  tekst: string
  endre: (t: Tilstand) => void
}
interface Grense {
  fjern: (t: Tilstand) => void
  /** Fra minste til største lemping. */
  trinn: Trinn[]
}

const PRISSTEG = 50_000

function grenser(alle: Leilighet[], t: Tilstand): Grense[] {
  const ut: Grense[] = []

  const avstander: number[] = []
  for (let m = 50; m <= 1000; m += 50) if (m > t.maksAvstand) avstander.push(m)
  ut.push({
    fjern: (n) => (n.maksAvstand = 1000),
    trinn: avstander.map((m) => ({
      tekst: `Øk avstanden til ${formaterTall(m)} meter`,
      endre: (n) => (n.maksAvstand = m),
    })),
  })

  for (const type of ['stor', 'liten'] as Type[]) {
    const hvem = type === 'stor' ? 'den store' : 'den lille'
    const f = t[type]
    const verdier = (felt: 'kvm' | 'totalpris', avrund: (n: number) => number) => [
      ...new Set(alle.flatMap((l) => (l[felt] === null ? [] : [avrund(l[felt])]))),
    ].sort((a, b) => a - b)

    for (const [felt, kilde, steg, enhet, navn] of [
      ['pris', 'totalpris', PRISSTEG, 'kr', 'prisen'],
      ['kvm', 'kvm', 1, 'm²', 'størrelsen'],
    ] as const) {
      const { fra, til } = f[felt]
      if (til !== null) {
        ut.push({
          fjern: (n) => (n[type][felt].til = null),
          trinn: verdier(kilde, (v) => Math.ceil(v / steg) * steg)
            .filter((v) => v > til)
            .map((v) => ({
              tekst: `Øk den høyeste ${navn} for ${hvem} til ${formaterTall(v)} ${enhet}`,
              endre: (n) => (n[type][felt].til = v),
            })),
        })
      }
      if (fra !== null) {
        ut.push({
          fjern: (n) => (n[type][felt].fra = null),
          trinn: verdier(kilde, (v) => Math.floor(v / steg) * steg)
            .filter((v) => v < fra)
            .reverse()
            .map((v) => ({
              tekst: `Senk den laveste ${navn} for ${hvem} til ${formaterTall(v)} ${enhet}`,
              endre: (n) => (n[type][felt].fra = v),
            })),
        })
      }
    }

    const soverom: Trinn[] = []
    for (let s = f.minSoverom - 1; s >= 1; s--) {
      soverom.push({
        tekst: `Senk kravet for ${hvem} til minst ${s} soverom`,
        endre: (n) => (n[type].minSoverom = s),
      })
    }
    if (soverom.length) ut.push({ fjern: (n) => (n[type].minSoverom = 1), trinn: soverom })

    const maksBuss = f.maksBuss
    if (maksBuss !== null) {
      ut.push({
        fjern: (n) => (n[type].maksBuss = null),
        trinn: [
          ...BUSSVALG.filter((m) => m > maksBuss).map((m) => ({
            tekst: `Øk gangtiden til buss for ${hvem} til ${m} minutter`,
            endre: (n: Tilstand) => void (n[type].maksBuss = m),
          })),
          { tekst: `Fjern grensen for gangtid til buss for ${hvem}`, endre: (n) => (n[type].maksBuss = null) },
        ],
      })
    }

    if (f.parkering !== 'alle') {
      const parkering: Trinn[] = []
      if (!f.visUkjentParkering) {
        parkering.push({
          tekst: `Vis også ukjent parkering for ${hvem}`,
          endre: (n) => (n[type].visUkjentParkering = true),
        })
      }
      if (f.parkering === 'maa_ha') {
        parkering.push({
          tekst: `Godta at parkering må kjøpes for ${hvem}`,
          endre: (n) => (n[type].parkering = 'har_eller_kan_kjopes'),
        })
      }
      parkering.push({
        tekst: `Dropp kravet om parkering for ${hvem}`,
        endre: (n) => (n[type].parkering = 'alle'),
      })
      ut.push({ fjern: (n) => (n[type].parkering = 'alle'), trinn: parkering })
    }
  }
  return ut
}

/**
 * Finner grensen som stopper flest par, og den minste endringen av den som gir treff.
 * Gir `null` når ingen enkelt endring hjelper.
 */
export function finnForslag(alle: Leilighet[], t: Tilstand): Forslag | null {
  const prov = (endre: (n: Tilstand) => void) => {
    const tilstand = structuredClone(t)
    endre(tilstand)
    return { tilstand, antallPar: beregn(alle, tilstand).par.length }
  }
  const rangert = grenser(alle, t)
    .map((g) => ({ g, stopper: prov(g.fjern).antallPar }))
    .filter((x) => x.stopper > 0)
    .sort((a, b) => b.stopper - a.stopper)
  for (const { g } of rangert) {
    for (const { tekst, endre } of g.trinn) {
      const r = prov(endre)
      if (r.antallPar > 0) return { tekst: `${tekst} for å få ${r.antallPar} par`, ...r }
    }
  }
  return null
}
