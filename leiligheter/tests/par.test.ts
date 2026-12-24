import { describe, expect, it } from 'vitest'
import data from '../public/leiligheter.json'
import { luftlinje, sammeBygg } from '../src/avstand'
import { lesTall } from '../src/format'
import { grupper } from '../src/gruppering'
import { beregn, finnPar, passer } from '../src/par'
import { startverdier } from '../src/startverdier'
import type { Leilighet } from '../src/typer'

const annonser = data as Leilighet[]

const lag = (endring: Partial<Leilighet>): Leilighet => ({
  id: 1, adresse: 'Testveien 1', lat: 59.92, lon: 10.95, kvm: 90, soverom: 3,
  totalpris: 7_000_000, felleskostnader: null, etasje: null, parkering: 'ja',
  finn: '', omtrentligPlassering: false, sistSjekket: '2026-12-23', solgt: false, ...endring,
})
const liten = (endring: Partial<Leilighet> = {}) =>
  lag({ id: 2, kvm: 40, soverom: 1, totalpris: 3_500_000, ...endring })

describe('avstand', () => {
  it('er 0 for samme punkt og 111,2 m per tusendels breddegrad', () => {
    expect(luftlinje({ lat: 59.92, lon: 10.95 }, { lat: 59.92, lon: 10.95 })).toBe(0)
    expect(luftlinje({ lat: 59.92, lon: 10.95 }, { lat: 59.921, lon: 10.95 })).toBeCloseTo(111.2, 1)
  })
  it('tar hensyn til at lengdegrader er kortere så langt nord', () => {
    expect(luftlinje({ lat: 60, lon: 10.95 }, { lat: 60, lon: 10.951 })).toBeCloseTo(55.6, 1)
  })
  it('kaller ikke omtrentlige plasseringer samme bygg', () => {
    expect(sammeBygg(lag({}), liten())).toBe(true)
    expect(sammeBygg(lag({ omtrentligPlassering: true }), liten())).toBe(false)
  })
})

describe('filter', () => {
  const f = startverdier().stor
  it('tar med grenseverdiene', () => {
    expect(passer(lag({ kvm: 80, soverom: 2, totalpris: 8_000_000 }), f)).toBe(true)
    expect(passer(lag({ kvm: 79 }), f)).toBe(false)
    expect(passer(lag({ soverom: 1 }), f)).toBe(false)
    expect(passer(lag({ totalpris: 8_000_001 }), f)).toBe(false)
  })
  it('behandler parkering etter kravet', () => {
    expect(passer(lag({ parkering: 'kan_kjopes' }), f)).toBe(true)
    expect(passer(lag({ parkering: 'nei' }), f)).toBe(false)
    expect(passer(lag({ parkering: 'ukjent' }), f)).toBe(true)
    expect(passer(lag({ parkering: 'ukjent' }), { ...f, visUkjentParkering: false })).toBe(false)
    expect(passer(lag({ parkering: 'kan_kjopes' }), { ...f, parkering: 'maa_ha' })).toBe(false)
    expect(passer(lag({ parkering: 'nei' }), { ...f, parkering: 'alle' })).toBe(true)
  })
  it('gjetter ikke på ukjente verdier', () => {
    expect(passer(lag({ totalpris: null }), f)).toBe(false)
    expect(passer(lag({ totalpris: null }), { ...f, pris: { fra: null, til: null } })).toBe(true)
  })
  it('skjuler solgte', () => expect(passer(lag({ solgt: true }), f)).toBe(false))
})

describe('par', () => {
  it('lager alle kombinasjoner innenfor avstanden', () => {
    const store = [lag({ id: 1 }), lag({ id: 3 })]
    const smaa = [liten({ id: 2 }), liten({ id: 4, lat: 59.921 }), liten({ id: 5, lat: 59.93 })]
    expect(finnPar(store, smaa, 200)).toHaveLength(4)
    expect(finnPar(store, smaa, 100)).toHaveLength(2)
    expect(finnPar(store, smaa, 0)).toHaveLength(2)
  })
  it('parer aldri en leilighet med seg selv, og teller ikke par to ganger', () => {
    const begge = [lag({ id: 1 }), lag({ id: 2 })]
    expect(finnPar(begge, begge, 200)).toHaveLength(1)
  })
  it('hopper over leiligheter uten koordinater, men melder fra', () => {
    const r = beregn([lag({}), liten({ lat: null, lon: null })], startverdier())
    expect(r.par).toHaveLength(0)
    expect(r.utenPlassering).toHaveLength(1)
  })
  it('viser dem uten par bare når det er valgt', () => {
    const alle = [lag({}), liten({ lat: 59.99 })]
    expect(beregn(alle, startverdier()).synlige).toHaveLength(0)
    const r = beregn(alle, { ...startverdier(), visUtenPar: true })
    expect(r.synlige.map((s) => s.harPar)).toEqual([false, false])
  })
  it('lar filtrene være uavhengige i startdataene', () => {
    const t = startverdier()
    const smaaFor = annonser.filter((l) => passer(l, t.liten)).map((l) => l.id)
    t.stor.pris.til = 7_000_000
    t.stor.kvm.fra = 90
    expect(annonser.filter((l) => passer(l, t.liten)).map((l) => l.id)).toEqual(smaaFor)
  })
})

describe('gruppering', () => {
  const boks = (id: number, x: number) => ({ x, y: 100, bredde: 100, hoyde: 50, innhold: [id] })
  it('samler merker som dekker hverandre, og lar resten stå', () => {
    const ut = grupper([boks(1, 0), boks(2, 60), boks(3, 400)], { bredde: 60, hoyde: 60 })
    expect(ut.map((b) => b.innhold)).toEqual([[1, 2], [3]])
  })
})

it('leser tall med mellomrom', () => {
  expect(lesTall('8 000 000')).toBe(8_000_000)
  expect(lesTall('')).toBeNull()
})
