import '@fontsource-variable/figtree/wght.css'
import './stil.css'
import { FilKilde, type Datakilde } from './datakilde'
import { lagPanel } from './filterpanel'
import { antall } from './format'
import { finnForslag } from './forslag'
import { Kart } from './kart'
import { enkeltKort, parKort } from './kort'
import { hentTilstand, lagreTilstand } from './lagring'
import { listeHtml, parNokkel } from './liste'
import { beregn, type Resultat } from './par'
import { startverdier } from './startverdier'
import type { Leilighet, Par, Sortering, Tilstand, Type } from './typer'
import { sorter } from './visning'

const finn = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const smal = matchMedia('(max-width: 1024px)')

const visFeil = (melding: string) => {
  const feil = finn('kartfeil')
  feil.textContent = melding
  feil.hidden = false
}

const kilde: Datakilde = new FilKilde()
const tilstand = hentTilstand()
let leiligheter: Leilighet[] = []
let resultat: Resultat = beregn([], tilstand)

/** Leiligheten det ble trykket på, og hvilken partner kortet viser nå. */
let valg: { id: number; type: Type; partner: number | null } | null = null

const motsatt = (type: Type): Type => (type === 'stor' ? 'liten' : 'stor')

const kart = new Kart(finn('kart'), {
  feil: visFeil,
  trykk: ({ leilighet, type }) => velg(leilighet.id, type),
  trykkUtenfor: () => lukkKort(),
})

/** Parene til den valgte leiligheten, nærmeste først. */
function parTilValgt(): Par[] {
  if (!valg) return []
  const { id, type } = valg
  return sorter(resultat.par.filter((p) => p[type].id === id), 'avstand')
}

function valgtPar(): Par | null {
  const v = valg
  return parTilValgt().find((p) => p[motsatt(v!.type)].id === v!.partner) ?? null
}

function velg(id: number, type: Type, partner?: number) {
  valg = { id, type, partner: null }
  valg.partner = partner ?? parTilValgt()[0]?.[motsatt(type)].id ?? null
  visKort()
  const kort = finn('kort')
  kort.scrollTop = 0
  kort.focus({ preventScroll: true })
  const par = valgtPar()
  if (par) kart.visPar(par, kort.offsetHeight)
}

function lukkKort() {
  if (!valg) return
  valg = null
  visKort()
}

function bla(steg: number) {
  const par = parTilValgt()
  const naa = par.indexOf(valgtPar()!)
  const neste = par[(naa + steg + par.length) % par.length]!
  valg!.partner = neste[motsatt(valg!.type)].id
  visKort()
  finn('kort').querySelector<HTMLElement>(`[data-bla="${steg}"]`)?.focus({ preventScroll: true })
  kart.visPar(neste, finn('kort').offsetHeight)
}

function visKort() {
  const kort = finn('kort')
  const alene = valg !== null && resultat.synlige.find((s) => s.leilighet.id === valg!.id && s.type === valg!.type)
  const mulige = parTilValgt()
  let par = valgtPar()
  if (!par && mulige[0]) {
    // Partneren passet ikke lenger. Vis den nærmeste som gjør det.
    par = mulige[0]
    valg!.partner = par[motsatt(valg!.type)].id
  }

  if (par) {
    kort.innerHTML = parKort(par, { type: motsatt(valg!.type), nr: mulige.indexOf(par) + 1, av: mulige.length })
    kart.velg([par.stor.id, par.liten.id], par)
  } else if (alene) {
    kort.innerHTML = enkeltKort(alene.leilighet, alene.type)
    kart.velg([alene.leilighet.id], null)
  } else {
    valg = null
    kort.innerHTML = ''
    kart.velg([], null)
  }
  kort.hidden = !valg
  document.body.classList.toggle('kort-aapent', valg !== null)
  for (const k of finn('par').querySelectorAll<HTMLElement>('[data-par]')) {
    if (par && k.dataset.par === parNokkel(par)) k.setAttribute('aria-current', 'true')
    else k.removeAttribute('aria-current')
  }
}

function visTomt() {
  const tomt = finn('tomt')
  tomt.hidden = resultat.par.length > 0
  tomt.replaceChildren()
  if (!tomt.hidden) {
    const forslag = finnForslag(leiligheter, tilstand)
    const overskrift = document.createElement('strong')
    overskrift.textContent = 'Ingen par passer filtrene'
    const tekst = document.createElement('p')
    tekst.textContent = forslag
      ? `${forslag.tekst}.`
      : 'Ingen enkelt endring er nok. Gjør flere av grensene romsligere, eller gå tilbake til startverdiene.'
    const knapp = document.createElement('button')
    knapp.type = 'button'
    knapp.className = 'knapp'
    knapp.textContent = forslag ? 'Gjør dette' : 'Tilbake til startverdiene'
    knapp.addEventListener('click', () => settTilstand(forslag?.tilstand ?? startverdier()))
    tomt.append(overskrift, tekst, knapp)
  }
  // På mobil dekker filterpanelet kartet, så forslaget må også stå der.
  const plass = document.body.classList.contains('panel-aapent') ? finn('panel').querySelector('header')! : finn('verktoy')
  plass.after(tomt)
}

function visListe() {
  finn('liste-tittel').textContent = `${resultat.par.length} par`
  finn('par').innerHTML = listeHtml(sorter(resultat.par, tilstand.sortering), null)
  finn<HTMLSelectElement>('sortering').value = tilstand.sortering
}

function oppdater() {
  resultat = beregn(leiligheter, tilstand)
  const r = resultat
  const tekst = `${antall(r.antallStore, 'stor', 'store')}, ${antall(r.antallSmaa, 'liten', 'små')}, ${r.par.length} par`
  for (const el of document.querySelectorAll('.antall')) el.textContent = tekst
  const uten = finn('uten-plassering')
  uten.hidden = r.utenPlassering.length === 0
  uten.textContent = `Mangler plassering og er ikke på kartet: ${r.utenPlassering.map((l) => l.adresse).join(', ')}`
  finn('lukk').textContent = r.par.length ? `Vis ${r.par.length} par på kartet` : 'Vis kartet'
  kart.vis(r.synlige)
  visListe()
  visKort()
  visTomt()
  lagreTilstand(tilstand)
}

let visPanel = () => {}
function settTilstand(ny: Tilstand) {
  Object.assign(tilstand, structuredClone(ny))
  visPanel()
  oppdater()
  if (!valg) kart.visAlt(resultat.synlige, true)
}

// Panelene
const settPanel = (aapent: boolean) => {
  document.body.classList.toggle('panel-aapent', aapent)
  finn('aapne').setAttribute('aria-expanded', String(aapent))
  visTomt()
  if (!aapent) finn('aapne').focus()
}
const settListe = (aapen: boolean) => {
  finn('liste').hidden = !aapen
  document.body.classList.toggle('liste-aapen', aapen)
  finn('aapne-liste').setAttribute('aria-expanded', String(aapen))
}

try {
  leiligheter = await kilde.hent()
  visPanel = lagPanel(finn('panel'), tilstand, oppdater)
  if (matchMedia('(min-width: 1500px)').matches) settListe(true)
  oppdater()
  kart.visAlt(resultat.synlige)

  finn('aapne').addEventListener('click', () => settPanel(true))
  finn('lukk').addEventListener('click', () => settPanel(false))
  finn('nullstill').addEventListener('click', () => settTilstand(startverdier()))
  finn('kopier').addEventListener('click', async () => {
    const knapp = finn('kopier')
    const tekst = knapp.textContent
    try {
      await navigator.clipboard.writeText(location.href)
      knapp.textContent = 'Lenken er kopiert'
    } catch {
      knapp.textContent = 'Kopier adressen øverst i nettleseren'
    }
    setTimeout(() => (knapp.textContent = tekst), 3000)
  })
  finn('aapne-liste').addEventListener('click', () => {
    settListe(Boolean(finn('liste').hidden))
    if (!finn('liste').hidden) finn('lukk-liste').focus()
  })
  finn('lukk-liste').addEventListener('click', () => {
    settListe(false)
    finn('aapne-liste').focus()
  })
  finn<HTMLSelectElement>('sortering').addEventListener('change', (e) => {
    tilstand.sortering = (e.target as HTMLSelectElement).value as Sortering
    visListe()
    visKort()
    lagreTilstand(tilstand)
  })
  finn('par').addEventListener('click', (e) => {
    const rad = (e.target as HTMLElement).closest<HTMLElement>('[data-par]')
    if (!rad) return
    const [stor, liten] = rad.dataset.par!.split('-').map(Number)
    if (smal.matches) settListe(false)
    velg(stor!, 'stor', liten)
  })
  finn('kort').addEventListener('click', (e) => {
    const knapp = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (knapp?.dataset.bla) bla(Number(knapp.dataset.bla))
    else if (knapp?.dataset.lukk !== undefined) lukkKort()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') lukkKort()
  })
} catch (e) {
  console.error(e)
  visFeil('Leilighetene kunne ikke lastes. Last siden på nytt.')
}
