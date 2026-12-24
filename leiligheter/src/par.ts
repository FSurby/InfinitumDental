import { harPlassering, luftlinje, sammeBygg } from './avstand'
import { bussNaer, gangtid } from './buss'
import type { Filter, Leilighet, Omraade, Par, Tilstand, Type } from './typer'

/** En ukjent verdi passer bare når det ikke er satt noen grense for den. */
function innenfor(verdi: number | null, { fra, til }: Omraade): boolean {
  if (verdi === null) return fra === null && til === null
  return (fra === null || verdi >= fra) && (til === null || verdi <= til)
}

function parkeringPasser(l: Leilighet, f: Filter): boolean {
  if (f.parkering === 'alle') return true
  if (l.parkering === 'ukjent') return f.visUkjentParkering
  if (f.parkering === 'maa_ha') return l.parkering === 'ja'
  return l.parkering !== 'nei'
}

/** Uten plassering vet vi ikke avstanden. Da meldes leiligheten som «mangler plassering» i stedet. */
function bussPasser(l: Leilighet, f: Filter): boolean {
  if (f.maksBuss === null) return true
  const naermest = bussNaer(l)[0]
  return !naermest || gangtid(naermest.avstand) <= f.maksBuss
}

export function passer(l: Leilighet, f: Filter): boolean {
  return (
    !l.solgt &&
    innenfor(l.kvm, f.kvm) &&
    innenfor(l.soverom, { fra: f.minSoverom || null, til: null }) &&
    innenfor(l.totalpris, f.pris) &&
    parkeringPasser(l, f) &&
    bussPasser(l, f)
  )
}

export function finnPar(store: Leilighet[], smaa: Leilighet[], maksAvstand: number): Par[] {
  const par: Par[] = []
  const sett = new Set<string>()
  for (const stor of store) {
    if (!harPlassering(stor)) continue
    for (const liten of smaa) {
      if (!harPlassering(liten) || liten.id === stor.id) continue
      const avstand = luftlinje(stor, liten)
      const naerNok = maksAvstand === 0 ? sammeBygg(stor, liten) : avstand <= maksAvstand
      if (!naerNok) continue
      // Overlapper filtrene, kan de samme to dukke opp begge veier. Tell dem én gang.
      const nokkel = [stor.id, liten.id].sort((a, b) => a - b).join('-')
      if (sett.has(nokkel)) continue
      sett.add(nokkel)
      par.push({ stor, liten, avstand })
    }
  }
  return par
}

export interface SynligLeilighet {
  leilighet: Leilighet
  type: Type
  harPar: boolean
}

export interface Resultat {
  par: Par[]
  synlige: SynligLeilighet[]
  antallStore: number
  antallSmaa: number
  /** Passer et filter, men mangler koordinater og kan derfor ikke pares. */
  utenPlassering: Leilighet[]
}

export function beregn(alle: Leilighet[], t: Tilstand): Resultat {
  const store = alle.filter((l) => passer(l, t.stor))
  const smaa = alle.filter((l) => passer(l, t.liten))
  const par = finnPar(store, smaa, t.maksAvstand)
  const storeIPar = new Set(par.map((p) => p.stor.id))
  const smaaIPar = new Set(par.map((p) => p.liten.id))

  const synlige: SynligLeilighet[] = []
  const lagtTil = new Set<number>()
  const leggTil = (l: Leilighet, type: Type, harPar: boolean) => {
    if (lagtTil.has(l.id) || !harPlassering(l)) return
    lagtTil.add(l.id)
    synlige.push({ leilighet: l, type, harPar })
  }
  for (const l of store) if (storeIPar.has(l.id)) leggTil(l, 'stor', true)
  for (const l of smaa) if (smaaIPar.has(l.id)) leggTil(l, 'liten', true)
  if (t.visUtenPar) {
    for (const l of store) leggTil(l, 'stor', false)
    for (const l of smaa) leggTil(l, 'liten', false)
  }

  return {
    par,
    synlige,
    antallStore: storeIPar.size,
    antallSmaa: smaaIPar.size,
    utenPlassering: [...new Set([...store, ...smaa])].filter((l) => !harPlassering(l)),
  }
}
