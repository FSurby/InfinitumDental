import type { Tilstand } from './typer'

export const startverdier = (): Tilstand => ({
  stor: {
    kvm: { fra: 80, til: null },
    minSoverom: 2,
    pris: { fra: null, til: 8_250_000 },
    parkering: 'har_eller_kan_kjopes',
    visUkjentParkering: true,
    maksBuss: null,
  },
  liten: {
    kvm: { fra: null, til: 45 },
    minSoverom: 1,
    pris: { fra: null, til: 4_400_000 },
    parkering: 'har_eller_kan_kjopes',
    visUkjentParkering: true,
    maksBuss: null,
  },
  maksAvstand: 200,
  visUtenPar: false,
  sortering: 'pris',
})

export const STEDER = [
  { navn: 'Triaden', lat: 59.919528, lon: 10.953133 },
  { navn: 'Metro', lat: 59.927674, lon: 10.957723 },
] as const
