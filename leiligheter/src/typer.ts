export type Parkering = 'ja' | 'kan_kjopes' | 'nei' | 'ukjent'

export type Eierform = 'selveier' | 'andel' | 'ukjent'

/** `null` betyr ukjent. Vi gjetter aldri. */
export interface Leilighet {
  id: number
  adresse: string
  lat: number | null
  lon: number | null
  kvm: number | null
  soverom: number | null
  /** Med fellesgjeld og omkostninger. */
  totalpris: number | null
  /** Del av totalprisen som ligger i borettslaget og betales ned over felleskostnadene. Mangler feltet, er den ukjent. */
  fellesgjeld?: number | null
  /** Mangler feltet, er den ukjent. */
  eierform?: Eierform
  felleskostnader: number | null
  etasje: number | null
  parkering: Parkering
  finn: string
  omtrentligPlassering: boolean
  /** ÅÅÅÅ-MM-DD */
  sistSjekket: string
  solgt: boolean
}

/** `null` betyr ingen grense. */
export interface Omraade {
  fra: number | null
  til: number | null
}

export type ParkeringKrav = 'alle' | 'har_eller_kan_kjopes' | 'maa_ha'

export interface Filter {
  kvm: Omraade
  minSoverom: number
  pris: Omraade
  parkering: ParkeringKrav
  /** Vis leiligheter der parkering er ukjent, merket «Parkering må avklares». */
  visUkjentParkering: boolean
  /** Anslåtte minutter å gå til buss mot Oslo og Lillestrøm. `null` betyr ingen grense. */
  maksBuss: number | null
}

export type Sortering = 'pris' | 'avstand' | 'maaned'

export interface Tilstand {
  stor: Filter
  liten: Filter
  /** Meter i luftlinje. 0 betyr samme bygg. */
  maksAvstand: number
  visUtenPar: boolean
  sortering: Sortering
}

export interface Par {
  stor: Leilighet
  liten: Leilighet
  /** Meter i luftlinje. */
  avstand: number
}

export type Type = 'stor' | 'liten'
