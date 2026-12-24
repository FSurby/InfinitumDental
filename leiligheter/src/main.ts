import '@fontsource-variable/figtree/wght.css'
import './stil.css'
import { FilKilde, type Datakilde } from './datakilde'
import { lagPanel } from './filterpanel'
import { antall } from './format'
import { Kart } from './kart'
import { beregn } from './par'
import { startverdier } from './startverdier'

const finn = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const feil = finn('kartfeil')
const visFeil = (melding: string) => {
  feil.textContent = melding
  feil.hidden = false
}

const kart = new Kart(finn('kart'), visFeil)
const kilde: Datakilde = new FilKilde()
const tilstand = startverdier()

try {
  const leiligheter = await kilde.hent()

  const oppdater = () => {
    const r = beregn(leiligheter, tilstand)
    kart.vis(r.synlige)
    const tekst = `${antall(r.antallStore, 'stor', 'store')}, ${antall(r.antallSmaa, 'liten', 'små')}, ${r.par.length} par`
    for (const el of document.querySelectorAll('.antall')) el.textContent = tekst
    const uten = finn('uten-plassering')
    uten.hidden = r.utenPlassering.length === 0
    uten.textContent = `Mangler plassering og er ikke på kartet: ${r.utenPlassering.map((l) => l.adresse).join(', ')}`
    finn('lukk').textContent = `Vis ${r.par.length} par på kartet`
    return r
  }

  lagPanel(finn('panel'), tilstand, oppdater)
  kart.visAlt(oppdater().synlige)
} catch (e) {
  console.error(e)
  visFeil('Leilighetene kunne ikke lastes. Last siden på nytt.')
}

const aapne = finn<HTMLButtonElement>('aapne')
const settPanel = (aapent: boolean) => {
  document.body.classList.toggle('panel-aapent', aapent)
  aapne.setAttribute('aria-expanded', String(aapent))
  if (!aapent) aapne.focus()
}
aapne.addEventListener('click', () => settPanel(true))
document.getElementById('lukk')?.addEventListener('click', () => settPanel(false))
