import { describe, expect, it } from 'vitest'
import data from '../public/leiligheter.json'
import { finnesFraFor, finnkode, gateadresse, slaaSammen, tilFil } from '../src/annonser'
import { luftlinje, sammeBygg } from '../src/avstand'
import { lesTall } from '../src/format'
import { bussNaer, gangtid } from '../src/buss'
import { finnForslag } from '../src/forslag'
import { dekker, gjorPlass, grupper } from '../src/gruppering'
import { fraParametre, tilParametre } from '../src/lagring'
import { beregn, finnPar, passer } from '../src/par'
import { startverdier } from '../src/startverdier'
import type { Leilighet } from '../src/typer'
import { finnLenke, parAvstand, samledeFelleskostnader, sorter, samletVedKjop, vedKjop } from '../src/visning'

const annonser = data as Leilighet[]

const lag = (endring: Partial<Leilighet>): Leilighet => ({
  id: 1, adresse: 'Testveien 1', lat: 59.92, lon: 10.95, kvm: 90, soverom: 3,
  totalpris: 7_000_000, felleskostnader: null, etasje: null, parkering: 'ja',
  finn: '', omtrentligPlassering: false, sistSjekket: '2026-12-23', solgt: false, ...endring,
})
const liten = (endring: Partial<Leilighet> = {}) =>
  lag({ id: 2, kvm: 40, soverom: 1, totalpris: 3_500_000, ...endring })

describe('fellesgjeld', () => {
  const stor = lag({ totalpris: 7_901_978, fellesgjeld: 3_900_000 })
  it('trekkes fra det som betales ved kjøp', () => {
    expect(vedKjop(stor)).toBe(4_001_978)
    expect(vedKjop(lag({ fellesgjeld: 0 }))).toBe(7_000_000)
  })
  it('gjelder ikke en selveier, som betales i sin helhet', () => {
    expect(vedKjop(lag({ eierform: 'selveier' }))).toBe(7_000_000)
    expect(vedKjop(lag({ eierform: 'andel' }))).toBeNull()
  })
  it('er ukjent når tallet mangler, også for paret', () => {
    expect(vedKjop(lag({}))).toBeNull()
    expect(samletVedKjop({ stor, liten: liten(), avstand: 0 })).toBeNull()
    expect(samletVedKjop({ stor, liten: liten({ fellesgjeld: 1_000_000 }), avstand: 0 })).toBe(6_501_978)
  })
})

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
    expect(passer(lag({ kvm: 80, soverom: 2, totalpris: 8_200_000 }), f)).toBe(true)
    expect(passer(lag({ kvm: 79 }), f)).toBe(false)
    expect(passer(lag({ soverom: 1 }), f)).toBe(false)
    expect(passer(lag({ totalpris: 8_200_001 }), f)).toBe(false)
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

it('har ingen grupper igjen når kartet er zoomet helt inn', () => {
  const piksler = (l: Leilighet) => {
    const verden = 512 * 2 ** 19.5
    const r = (l.lat! * Math.PI) / 180
    return { x: ((l.lon! + 180) / 360) * verden, y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * verden }
  }
  const bygg = Map.groupBy(annonser, (l) => `${l.lat},${l.lon}`)
  const bokser = [...bygg.values()].map((b) => ({ ...piksler(b[0]!), bredde: 134, hoyde: 56 * b.length, innhold: b }))
  expect(grupper(bokser, { bredde: 104, hoyde: 80 })).toHaveLength(bygg.size)
})

it('flytter andre merker vekk fra det valgte paret', () => {
  const boks = (id: number, x: number) => ({ x, y: 100, bredde: 100, hoyde: 50, innhold: [id] })
  const fast = boks(9, 0)
  const ut = gjorPlass([boks(1, 0), boks(2, 30), boks(3, 400)], [fast], { bredde: 60, hoyde: 60 })
  expect(ut.some((b) => dekker(b, fast))).toBe(false)
  expect(ut.flatMap((b) => b.innhold).sort()).toEqual([1, 2, 3])
})

describe('forslag ved null par', () => {
  it('foreslår minste avstand som gir par', () => {
    const f = finnForslag([lag({}), liten({ lat: 59.923 }), liten({ id: 3, lat: 59.923 })], startverdier())!
    expect(f.tekst).toBe('Øk avstanden til 350 meter for å få 2 par')
    expect(f.tilstand.maksAvstand).toBe(350)
  })
  it('foreslår pris når det er prisen som stopper, uten å røre det andre filteret', () => {
    const t = startverdier()
    t.liten.pris.til = 4_000_000
    const foer = structuredClone(t)
    const f = finnForslag([lag({}), liten({ totalpris: 4_120_000 })], t)!
    expect(f.tilstand.liten.pris.til).toBe(4_150_000)
    expect(f.tilstand.stor).toEqual(t.stor)
    expect(t).toEqual(foer)
  })
  it('sier fra når ingen enkelt endring hjelper', () => {
    expect(finnForslag([lag({ totalpris: 9_000_000 }), liten({ totalpris: 5_000_000 })], startverdier())).toBeNull()
  })
  it('lover aldri et annet antall par enn det blir', () => {
    const t = startverdier()
    t.maksAvstand = 0
    t.stor.pris.til = 5_000_000
    const f = finnForslag(annonser, t)!
    expect(beregn(annonser, f.tilstand).par).toHaveLength(f.antallPar)
  })
})

describe('adressen', () => {
  it('bevarer alle filtre', () => {
    const t = startverdier()
    t.stor.kvm = { fra: null, til: 120 }
    t.liten.parkering = 'maa_ha'
    t.liten.visUkjentParkering = false
    t.maksAvstand = 0
    t.visUtenPar = true
    t.sortering = 'maaned'
    expect(fraParametre(new URLSearchParams(tilParametre(t).toString()))).toEqual(t)
  })
  it('bruker startverdien når noe er ugyldig', () => {
    expect(fraParametre(new URLSearchParams('stor_m2=tull&stor_soverom=99&avstand=-5&sorter=x'))).toEqual(startverdier())
  })
})

describe('kortet', () => {
  it('sier at summen er ukjent når ett av tallene mangler', () => {
    expect(samledeFelleskostnader({ stor: lag({}), liten: liten({ felleskostnader: 2000 }), avstand: 0 })).toBeNull()
  })
  it('merker omtrentlig avstand', () => {
    expect(parAvstand({ stor: lag({ omtrentligPlassering: true }), liten: liten(), avstand: 84.4 })).toBe('Ca. 84 meter')
  })
  it('sorterer ukjent månedskostnad sist', () => {
    const p = (f: number | null) => ({ stor: lag({ felleskostnader: f }), liten: liten({ felleskostnader: 1 }), avstand: 0 })
    expect(sorter([p(null), p(9), p(3)], 'maaned').map((x) => x.stor.felleskostnader)).toEqual([3, 9, null])
  })
  it('slipper bare gjennom lenker til FINN', () => {
    expect(finnLenke(lag({ finn: 'javascript:alert(1)' }))).toBeNull()
    expect(finnLenke(lag({ finn: 'https://finn.no.eksempel.com/' }))).toBeNull()
    expect(finnLenke(annonser[0]!)).toBe(annonser[0]!.finn)
  })
})

describe('buss', () => {
  const id = (n: number) => annonser.find((l) => l.id === n)!
  it('finner nærmeste holdeplass for hver linje, nærmest først', () => {
    const b = bussNaer(id(14))
    expect(b[0]!.holdeplass.navn).toBe('Triaden')
    expect(b[0]!.avstand).toBeCloseTo(128, -1)
    const to = bussNaer(id(18))
    expect(to.map((x) => x.holdeplass.linjer[0]).sort()).toEqual(['100', '110'])
    expect(to[0]!.avstand).toBeLessThanOrEqual(to[1]!.avstand)
  })
  it('anslår gangtid med tillegg for omvei', () => {
    expect([10, 128, 242, 596].map(gangtid)).toEqual([1, 3, 4, 10])
  })
  it('begrenser bare den lille, og følger med i lenken', () => {
    const t = startverdier()
    t.liten.maksBuss = 5
    t.liten.pris.til = 4_000_000
    const uten = startverdier()
    const smaa = annonser.filter((l) => l.id <= 32 && passer(l, t.liten)).map((l) => l.id)
    expect(smaa).toEqual([14, 15, 19, 20, 21])
    // Den store skal gi samme treff som uten bussgrense, uansett hvor mange annonser som legges til.
    expect(annonser.filter((l) => passer(l, t.stor))).toEqual(annonser.filter((l) => passer(l, uten.stor)))
    expect(fraParametre(tilParametre(t))).toEqual(t)
  })
  it('foreslår lengre gangtid når bussen stopper alle', () => {
    const t = startverdier()
    t.liten.maksBuss = 3
    const f = finnForslag([lag({ lat: 59.92018, lon: 10.952 }), liten({ lat: 59.920204, lon: 10.951538 })], t)!
    expect(f.tekst).toBe('Øk gangtiden til buss for den lille til 5 minutter for å få 1 par')
  })
  it('skjuler ikke leiligheter uten plassering i stillhet', () => {
    const t = startverdier()
    t.liten.maksBuss = 3
    expect(beregn([lag({}), liten({ lat: null, lon: null })], t).utenPlassering).toHaveLength(1)
  })
})

describe('annonser', () => {
  const lenke = (type: string, kode: number) => `https://www.finn.no/realestate/${type}/ad.html?finnkode=${kode}`
  it('kjenner igjen en vanlig annonse på FINN-koden, også når adressen er skrevet litt annerledes', () => {
    expect(finnesFraFor({ adresse: 'Idrettsgata 34, Lørenskog', finn: lenke('homes', 467365662) }, annonser)?.id).toBe(11)
    expect(finnesFraFor({ adresse: 'Idrettsgata 34', finn: lenke('homes', 999999999) }, annonser)).toBeNull()
  })
  it('blander ikke leiligheter i samme prosjekt', () => {
    const finn = lenke('project', 320745382)
    expect(finnesFraFor({ adresse: 'ingvald kristiansens gate 17 (K602)', finn }, annonser)?.id).toBe(21)
    expect(finnesFraFor({ adresse: 'Ingvald Kristiansens gate 17 (B101)', finn }, annonser)).toBeNull()
  })
  it('leser FINN-koden bare fra finn.no', () => {
    expect(finnkode('https://www.finn.no/realestate/homes/ad.html?x=1&finnkode=123456789')).toBe('123456789')
    expect(finnkode('https://eksempel.no/?finnkode=123456789')).toBeNull()
  })
  it('finner gateadressen', () => expect(gateadresse('Storgata 5B (H0301), 1473 Lørenskog')).toBe('Storgata 5B'))
  it('lar nettleserens endringer gå foran, til filen er sjekket senere', () => {
    const endret = lag({ totalpris: 1, sistSjekket: '2026-12-24' })
    expect(slaaSammen([lag({})], [endret])[0]!.totalpris).toBe(1)
    expect(slaaSammen([lag({ sistSjekket: '2026-12-25' })], [endret])[0]!.totalpris).toBe(7_000_000)
  })
  it('eksporterer en fil som kan leses inn igjen', () => expect(JSON.parse(tilFil(annonser))).toEqual(annonser))
})

it('leser tall med mellomrom', () => {
  expect(lesTall('8 000 000')).toBe(8_000_000)
  expect(lesTall('')).toBeNull()
})
