import { LngLatBounds, Map as MapLibreKart, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { harPlassering } from './avstand'
import { bussNaer, gangtid, HOLDEPLASSER } from './buss'
import { antall, kortPris } from './format'
import { dekker, gjorPlass, grupper, type Boks } from './gruppering'
import type { SynligLeilighet } from './par'
import { STEDER } from './startverdier'
import type { Leilighet, Par } from './typer'

setWorkerUrl(new URL(workerUrl, location.href).href)

const STIL = 'https://tiles.openfreemap.org/styles/positron'

// Må stemme med målene i stil.css.
const STOR = { bredde: 132, hoyde: 56 }
const LITEN = { bredde: 134, hoyde: 48 }
const SKILT = { bredde: 100, hoyde: 32 }
const GRUPPE = { bredde: 104, hoyde: 80 }

export class Kart {
  readonly kart: MapLibreKart
  private merker: Marker[] = []
  private synlige: SynligLeilighet[] = []
  private skilt: Marker[] = []
  /** Kortet dekker en del av kartet. */
  private kort: HTMLElement | null = null
  private steder: { lat: number; lon: number; navn: HTMLElement }[] = []

  private valgt: { ider: number[]; par: Par | null; liten: Leilighet | null } = { ider: [], par: null, liten: null }

  constructor(
    element: HTMLElement,
    private readonly ved: {
      feil: (melding: string) => void
      trykk: (s: SynligLeilighet) => void
      trykkUtenfor: () => void
    },
  ) {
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
      attributionControl: false,
      locale: {
        'NavigationControl.ZoomIn': 'Zoom inn',
        'NavigationControl.ZoomOut': 'Zoom ut',
        'Map.Title': 'Kart',
      },
    })
    this.kart.touchZoomRotate.disableRotation()
    this.kart.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    this.kart.addControl(
      {
        onAdd: () => {
          const boks = document.createElement('div')
          boks.className = 'maplibregl-ctrl maplibregl-ctrl-group'
          boks.innerHTML = `<button type="button" class="vis-alt" title="Vis hele området" aria-label="Vis hele området">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/></svg>
          </button>`
          boks.firstElementChild!.addEventListener('click', () => this.visAlt(this.synlige, true))
          return boks
        },
        onRemove: () => {},
      },
      'top-right',
    )

    let klart = false
    this.kart.on('load', () => (klart = true))
    this.kart.once('style.load', () => {
      this.kart.addSource('strek', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      this.kart.addSource('gaa', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      this.kart.addLayer({
        id: 'gaa',
        type: 'line',
        source: 'gaa',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#c4161c', 'line-width': 5, 'line-dasharray': [0.1, 2] },
      })
      this.kart.addSource('buss', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: HOLDEPLASSER.flatMap((h) =>
            h.punkter.map(([lat, lon], i) => ({
              type: 'Feature' as const,
              // Navnet står bare ved det ene punktet, ellers ville det stått dobbelt.
              properties: { venstre: h.navn === 'Lørenskog sentrum', navn: i === 0 ? `${h.navn}\nbuss ${h.linjer.join(', ')}` : '' },
              geometry: { type: 'Point' as const, coordinates: [lon!, lat!] },
            })),
          ),
        },
      })
      this.kart.addLayer({
        id: 'buss',
        type: 'circle',
        source: 'buss',
        paint: {
          'circle-color': '#c4161c',
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 4, 16, 7],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      })
      this.kart.addLayer({
        id: 'bussnavn',
        type: 'symbol',
        source: 'buss',
        minzoom: 13.8,
        layout: {
          'text-field': ['get', 'navn'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 15,
          // Navnet på Lørenskog sentrum står til venstre, så det ikke dekker «Metro».
          'text-anchor': ['case', ['get', 'venstre'], 'right', 'left'],
          'text-justify': ['case', ['get', 'venstre'], 'right', 'left'],
          'text-offset': ['case', ['get', 'venstre'], ['literal', [-0.8, 0]], ['literal', [0.8, 0]]],
        },
        paint: { 'text-color': '#a01217', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
      })
      this.kart.addLayer({
        id: 'strek',
        type: 'line',
        source: 'strek',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#16202b', 'line-width': 5 },
      })
      this.tegnStrek()
      // Stilen er blek med vilje. Gatenavnene må likevel kunne leses.
      for (const lag of this.kart.getStyle().layers) {
        if (lag.type !== 'symbol' || !lag.id.startsWith('highway-name')) continue
        this.kart.setPaintProperty(lag.id, 'text-color', '#3a4550')
        this.kart.setLayoutProperty(lag.id, 'text-size', ['interpolate', ['linear'], ['zoom'], 13, 13, 16, 16, 19, 20])
      }
    })
    this.kart.on('error', (e) => {
      console.error(e.error)
      if (!klart) this.ved.feil('Kartet kunne ikke lastes. Sjekk nettforbindelsen og last siden på nytt.')
    })
    this.kart.on('click', () => this.ved.trykkUtenfor())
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
  visAlt(synlige: SynligLeilighet[], animer = false) {
    const grenser = new LngLatBounds()
    for (const s of STEDER) grenser.extend([s.lon, s.lat])
    for (const { leilighet: l } of synlige) if (harPlassering(l)) grenser.extend([l.lon, l.lat])
    this.kart.fitBounds(grenser, { padding: { top: 110, bottom: 90, left: 70, right: 80 }, animate: animer })
  }

  vis(synlige: SynligLeilighet[]) {
    this.synlige = synlige
    this.tegn()
  }

  /** Fremhever ett par, eller én leilighet uten par. Fra den lille går en stiplet linje til buss. */
  velg(ider: number[], par: Par | null, liten: Leilighet | null) {
    this.valgt = { ider, par, liten }
    this.tegnStrek()
    this.tegn()
  }

  /** Flytter kartet så begge leilighetene synes over kortet. */
  visPar({ stor, liten }: Par, kort: HTMLElement) {
    if (!harPlassering(stor) || !harPlassering(liten)) return
    const grenser = new LngLatBounds()
    grenser.extend([stor.lon, stor.lat]).extend([liten.lon, liten.lat])
    const buss = bussNaer(liten)[0]
    if (buss) grenser.extend([buss.punkt.lon, buss.punkt.lat])
    this.kart.resize()
    this.kort = kort
    const { clientHeight: hoyde, clientWidth: bredde } = this.kart.getContainer()
    // Er det god plass, ligger kortet i hjørnet, og kartet bruker resten av bredden.
    const vedSiden = bredde - kort.offsetWidth > 360
    const bunn = vedSiden ? 70 : Math.min(kort.offsetHeight + 40, hoyde - 200)
    this.kart.fitBounds(grenser, { padding: { top: 130, bottom: bunn, left: vedSiden ? kort.offsetWidth + 90 : 75, right: 85 }, maxZoom: 17.5, duration: 500 })
  }

  private tegnStrek() {
    const l = this.valgt.liten
    this.kart.getSource<GeoJSONSource>('gaa')?.setData({
      type: 'FeatureCollection',
      features: (l ? bussNaer(l) : []).map((b) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [[l!.lon!, l!.lat!], [b.punkt.lon, b.punkt.lat]] },
      })),
    })
    const p = this.valgt.par
    const punkter = p ? [[p.stor.lon!, p.stor.lat!], [p.liten.lon!, p.liten.lat!]] : []
    this.kart.getSource<GeoJSONSource>('strek')?.setData({
      type: 'FeatureCollection',
      features: p ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: punkter } }] : [],
    })
  }

  private tegn() {
    // Leiligheter i samme bygg har samme punkt og stables i én søyle.
    const bygg = new Map<string, Boks<SynligLeilighet>>()
    for (const s of this.synlige) {
      const l = s.leilighet
      if (!harPlassering(l)) continue
      const maal = s.type === 'stor' ? STOR : LITEN
      // Det valgte paret holdes utenfor gruppene, så det alltid synes.
      const nokkel = `${l.lat},${l.lon},${this.erValgt(s)}`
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
    const alle = [...bygg.values()]
    let faste = alle.filter((b) => this.erValgt(b.innhold[0]!))
    const [a, b] = faste
    if (a && b && dekker(a, b)) {
      // Zoomet langt ut ligger de to oppå hverandre. Da stables de.
      faste = [{ x: (a.x + b.x) / 2, y: Math.max(a.y, b.y), bredde: Math.max(a.bredde, b.bredde), hoyde: a.hoyde + b.hoyde, innhold: [...a.innhold, ...b.innhold] }]
    }
    const andre = grupper(alle.filter((b) => !this.erValgt(b.innhold[0]!)), GRUPPE)
    const bokser = [...gjorPlass(andre, faste, GRUPPE), ...faste]
    this.plasserStedsnavn(bokser)
    this.tegnGangtid(bokser)
    this.merker = bokser.map((boks) => {
      const punkter = new Set(boks.innhold.map((s) => `${s.leilighet.lat},${s.leilighet.lon}`))
      const erBygg = punkter.size === 1 || faste.includes(boks)
      const element = erBygg ? this.byggElement(boks.innhold) : this.gruppeElement(boks.innhold)
      return new Marker({ element, anchor: 'bottom' }).setLngLat(this.kart.unproject([boks.x, boks.y])).addTo(this.kart)
    })
  }

  /** Skilt med gangtid på hver stiplet linje, der linjen er synlig. */
  private tegnGangtid(bokser: Boks<SynligLeilighet>[]) {
    for (const s of this.skilt) s.remove()
    this.skilt = []
    const l = this.valgt.liten
    if (!l || !harPlassering(l)) return
    const flate = this.kart.getContainer().getBoundingClientRect()
    const hindre: Boks<unknown>[] = [...bokser]
    if (this.kort && !this.kort.hidden) {
      const k = this.kort.getBoundingClientRect()
      hindre.push({ x: k.left - flate.left + k.width / 2, y: k.bottom - flate.top, bredde: k.width, hoyde: k.height, innhold: [] })
    }
    const fra = this.kart.project([l.lon, l.lat])
    for (const b of bussNaer(l)) {
      const til = this.kart.project([b.punkt.lon, b.punkt.lat])
      const ledig = [0.5, 0.6, 0.4, 0.7, 0.3, 0.8, 0.2, 0.9]
        .map((del) => ({ x: fra.x + (til.x - fra.x) * del, y: fra.y + (til.y - fra.y) * del }))
        .find((p) => {
          const skilt = { ...p, y: p.y + SKILT.hoyde / 2, ...SKILT, innhold: [] }
          const inne =
            p.x > SKILT.bredde / 2 && p.x < flate.width - SKILT.bredde / 2 &&
            p.y > SKILT.hoyde / 2 && p.y < flate.height - SKILT.hoyde / 2
          return inne && !hindre.some((h) => dekker(skilt, h))
        })
      if (!ledig) continue
      hindre.push({ x: ledig.x, y: ledig.y + SKILT.hoyde / 2, ...SKILT, innhold: [] })
      const element = document.createElement('div')
      element.className = 'gangtid'
      element.textContent = `ca. ${gangtid(b.avstand)} min`
      this.skilt.push(new Marker({ element }).setLngLat(this.kart.unproject([ledig.x, ledig.y])).addTo(this.kart))
    }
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

  private erValgt(s: SynligLeilighet) {
    return this.valgt.ider.includes(s.leilighet.id)
  }

  private byggElement(innhold: SynligLeilighet[]): HTMLElement {
    const el = document.createElement('div')
    el.className = `bygg${this.erValgt(innhold[0]!) ? ' valgt' : ''}`
    const sortert = [...innhold].sort(
      (a, b) =>
        Number(a.type === 'liten') - Number(b.type === 'liten') ||
        (a.leilighet.totalpris ?? Infinity) - (b.leilighet.totalpris ?? Infinity),
    )
    for (const s of sortert) {
      const { leilighet: l, type, harPar } = s
      const knapp = document.createElement('button')
      knapp.type = 'button'
      knapp.className = `merke ${type}${harPar ? '' : ' uten-par'}`
      const navn = type === 'stor' ? 'Stor' : 'Liten'
      const etikett = document.createElement('span')
      const sterk = document.createElement('b')
      sterk.textContent = navn
      etikett.append(sterk, ` ${kortPris(l.totalpris)}`)
      knapp.append(etikett)
      knapp.setAttribute('aria-label', `${navn} leilighet, ${l.adresse}, ${kortPris(l.totalpris)}`)
      if (this.erValgt(s)) knapp.setAttribute('aria-current', 'true')
      knapp.addEventListener('click', (e) => {
        e.stopPropagation()
        this.ved.trykk(s)
      })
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
    knapp.addEventListener('click', (e) => {
      e.stopPropagation()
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
