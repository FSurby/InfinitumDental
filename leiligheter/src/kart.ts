import { LngLatBounds, Map as MapLibreKart, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { harPlassering } from './avstand'
import { antall, kortPris } from './format'
import { grupper, type Boks } from './gruppering'
import type { SynligLeilighet } from './par'
import { STEDER } from './startverdier'

setWorkerUrl(new URL(workerUrl, location.href).href)

const STIL = 'https://tiles.openfreemap.org/styles/positron'

// Må stemme med målene i stil.css.
const STOR = { bredde: 132, hoyde: 56 }
const LITEN = { bredde: 134, hoyde: 48 }
const GRUPPE = { bredde: 104, hoyde: 80 }

export class Kart {
  readonly kart: MapLibreKart
  private merker: Marker[] = []
  private synlige: SynligLeilighet[] = []
  private steder: { lat: number; lon: number; navn: HTMLElement }[] = []

  constructor(element: HTMLElement, vedFeil: (melding: string) => void) {
    const grenser = new LngLatBounds()
    for (const s of STEDER) grenser.extend([s.lon, s.lat])

    this.kart = new MapLibreKart({
      container: element,
      style: STIL,
      bounds: grenser,
      fitBoundsOptions: { padding: 60 },
      minZoom: 11,
      maxZoom: 19.5,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: false },
      locale: {
        'NavigationControl.ZoomIn': 'Zoom inn',
        'NavigationControl.ZoomOut': 'Zoom ut',
        'Map.Title': 'Kart',
      },
    })
    this.kart.touchZoomRotate.disableRotation()
    this.kart.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    let klart = false
    this.kart.on('load', () => (klart = true))
    this.kart.once('style.load', () => {
      // Stilen er blek med vilje. Gatenavnene må likevel kunne leses.
      for (const lag of this.kart.getStyle().layers) {
        if (lag.type !== 'symbol' || !lag.id.startsWith('highway-name')) continue
        this.kart.setPaintProperty(lag.id, 'text-color', '#3a4550')
        this.kart.setLayoutProperty(lag.id, 'text-size', ['interpolate', ['linear'], ['zoom'], 13, 13, 16, 16, 19, 20])
      }
    })
    this.kart.on('error', (e) => {
      console.error(e.error)
      if (!klart) vedFeil('Kartet kunne ikke lastes. Sjekk nettforbindelsen og last siden på nytt.')
    })
    this.kart.on('moveend', () => this.tegn())

    for (const s of STEDER) {
      const el = document.createElement('div')
      el.className = 'sted'
      const navn = document.createElement('span')
      navn.textContent = s.navn
      navn.className = 'hoyre'
      el.append(navn)
      this.steder.push({ lat: s.lat, lon: s.lon, navn })
      new Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(this.kart)
    }
  }

  /** Flytter kartet så alle leilighetene og de faste stedene er med. */
  visAlt(synlige: SynligLeilighet[]) {
    const grenser = new LngLatBounds()
    for (const s of STEDER) grenser.extend([s.lon, s.lat])
    for (const { leilighet: l } of synlige) if (harPlassering(l)) grenser.extend([l.lon, l.lat])
    this.kart.fitBounds(grenser, { padding: { top: 110, bottom: 90, left: 70, right: 80 }, animate: false })
  }

  vis(synlige: SynligLeilighet[]) {
    this.synlige = synlige
    this.tegn()
  }

  private tegn() {
    // Leiligheter i samme bygg har samme punkt og stables i én søyle.
    const bygg = new Map<string, Boks<SynligLeilighet>>()
    for (const s of this.synlige) {
      const l = s.leilighet
      if (!harPlassering(l)) continue
      const maal = s.type === 'stor' ? STOR : LITEN
      const nokkel = `${l.lat},${l.lon}`
      const finnes = bygg.get(nokkel)
      if (finnes) {
        finnes.innhold.push(s)
        finnes.hoyde += maal.hoyde
        finnes.bredde = Math.max(finnes.bredde, maal.bredde)
      } else {
        const p = this.kart.project([l.lon, l.lat])
        bygg.set(nokkel, { x: p.x, y: p.y, ...maal, innhold: [s] })
      }
    }

    for (const m of this.merker) m.remove()
    const bokser = grupper([...bygg.values()], GRUPPE)
    this.plasserStedsnavn(bokser)
    this.merker = bokser.map((boks) => {
      const punkter = new Set(boks.innhold.map((s) => `${s.leilighet.lat},${s.leilighet.lon}`))
      const erBygg = punkter.size === 1
      const element = erBygg ? this.byggElement(boks.innhold) : this.gruppeElement(boks.innhold)
      const sted = erBygg
        ? ([boks.innhold[0]!.leilighet.lon!, boks.innhold[0]!.leilighet.lat!] as [number, number])
        : this.kart.unproject([boks.x, boks.y])
      return new Marker({ element, anchor: 'bottom' }).setLngLat(sted).addTo(this.kart)
    })
  }

  /** Legger stedsnavnet på den siden av punktet der merkene dekker minst. */
  private plasserStedsnavn(bokser: Boks<SynligLeilighet>[]) {
    for (const { lat, lon, navn } of this.steder) {
      const p = this.kart.project([lon, lat])
      const b = navn.offsetWidth
      const sider = { hoyre: [20 + b / 2, 0], venstre: [-20 - b / 2, 0], under: [0, 20], over: [0, -20] } as const
      const dekket = ([dx, dy]: readonly [number, number]) =>
        bokser.reduce((sum, k) => {
          const bredde = Math.min(p.x + dx + b / 2, k.x + k.bredde / 2) - Math.max(p.x + dx - b / 2, k.x - k.bredde / 2)
          const hoyde = Math.min(p.y + dy + 12, k.y) - Math.max(p.y + dy - 12, k.y - k.hoyde)
          return sum + Math.max(0, bredde) * Math.max(0, hoyde)
        }, 0)
      navn.className = (Object.keys(sider) as (keyof typeof sider)[]).reduce((best, side) =>
        dekket(sider[side]) < dekket(sider[best]) ? side : best,
      )
    }
  }

  private byggElement(innhold: SynligLeilighet[]): HTMLElement {
    const el = document.createElement('div')
    el.className = 'bygg'
    const sortert = [...innhold].sort(
      (a, b) =>
        Number(a.type === 'liten') - Number(b.type === 'liten') ||
        (a.leilighet.totalpris ?? Infinity) - (b.leilighet.totalpris ?? Infinity),
    )
    for (const { leilighet: l, type, harPar } of sortert) {
      const knapp = document.createElement('button')
      knapp.type = 'button'
      knapp.className = `merke ${type}${harPar ? '' : ' uten-par'}`
      const navn = type === 'stor' ? 'Stor' : 'Liten'
      const innhold = document.createElement('span')
      const sterk = document.createElement('b')
      sterk.textContent = navn
      innhold.append(sterk, ` ${kortPris(l.totalpris)}`)
      knapp.append(innhold)
      knapp.setAttribute('aria-label', `${navn} leilighet, ${l.adresse}, ${kortPris(l.totalpris)}`)
      el.append(knapp)
    }
    return el
  }

  private gruppeElement(innhold: SynligLeilighet[]): HTMLElement {
    const store = innhold.filter((s) => s.type === 'stor').length
    const smaa = innhold.length - store
    const deler = [store && antall(store, 'stor', 'store'), smaa && antall(smaa, 'liten', 'små')].filter(Boolean)
    const knapp = document.createElement('button')
    knapp.type = 'button'
    knapp.className = `gruppe${innhold.some((s) => s.harPar) ? '' : ' uten-par'}`
    knapp.setAttribute('aria-label', `${innhold.length} leiligheter: ${deler.join(' og ')}. Trykk for å zoome inn.`)
    const tall = document.createElement('b')
    tall.textContent = String(innhold.length)
    knapp.append(tall)
    for (const d of deler) {
      const linje = document.createElement('span')
      linje.textContent = String(d)
      knapp.append(linje)
    }
    knapp.addEventListener('click', () => {
      const grenser = new LngLatBounds()
      for (const { leilighet: l } of innhold) grenser.extend([l.lon!, l.lat!])
      const kamera = this.kart.cameraForBounds(grenser, { padding: 130, maxZoom: 19.5 })
      if (!kamera) return
      // Alltid minst ett tydelig steg inn, så trykket aldri føles uten virkning.
      const zoom = Math.min(19.5, Math.max(kamera.zoom ?? 0, this.kart.getZoom() + 1))
      this.kart.easeTo({ ...kamera, zoom })
    })
    return knapp
  }
}
