import { BUSSVALG } from './buss'
import { avstandTekst, formaterTall, lesTall } from './format'
import type { Filter, Omraade, ParkeringKrav, Tilstand, Type } from './typer'

const KRAV: [ParkeringKrav, string][] = [
  ['har_eller_kan_kjopes', 'Har, eller kan kjøpes'],
  ['maa_ha', 'Må ha plass'],
  ['alle', 'Spiller ingen rolle'],
]

const filterHtml = (type: Type, tittel: string) => `
  <fieldset class="filter ${type}" data-filter="${type}">
    <legend><span class="prove" aria-hidden="true"></span>${tittel}</legend>
    ${omraadeHtml(type, 'kvm', 'Størrelse', 'm²')}
    <div class="rad">
      <span id="${type}-soverom">Soverom</span>
      <div class="valg" role="group" aria-labelledby="${type}-soverom">
        ${[1, 2, 3, 4].map((n) => `<button type="button" data-soverom="${n}" aria-label="Minst ${n} soverom">${n}+</button>`).join('')}
      </div>
    </div>
    ${omraadeHtml(type, 'pris', 'Totalpris', 'kr')}
    <div class="rad">
      <label for="${type}-parkering">Parkering</label>
      <select id="${type}-parkering">${KRAV.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
    </div>
    <label class="avkryss" data-ukjent-rad><input type="checkbox" data-ukjent /> Vis også ukjent parkering</label>
    ${
      type === 'liten'
        ? `<div class="rad">
      <label for="liten-buss">Til buss</label>
      <select id="liten-buss" data-buss><option value="">Ingen grense</option>${BUSSVALG.map((m) => `<option value="${m}">Høyst ${m} meter</option>`).join('')}</select>
    </div>
    <p class="hint"><i class="bussprikk" aria-hidden="true"></i>Buss til Oslo og Lillestrøm. Meter er i luftlinje, og minutter å gå er et anslag.</p>`
        : ''
    }
  </fieldset>`

const omraadeHtml = (type: Type, felt: 'kvm' | 'pris', navn: string, enhet: string) => `
  <div class="rad" role="group" aria-label="${navn}">
    <span>${navn}</span>
    <div class="omraade">
      <input type="text" inputmode="numeric" autocomplete="off" placeholder="Fra" aria-label="${navn} fra, ${enhet}" data-felt="${felt}" data-ende="fra" id="${type}-${felt}-fra" />
      <span aria-hidden="true">–</span>
      <input type="text" inputmode="numeric" autocomplete="off" placeholder="Til" aria-label="${navn} til, ${enhet}" data-felt="${felt}" data-ende="til" id="${type}-${felt}-til" />
      <span class="enhet" aria-hidden="true">${enhet}</span>
    </div>
  </div>`

/**
 * Bygger panelet én gang. Hver kontroll endrer bare sitt eget felt i tilstanden.
 * Returnerer en funksjon som viser tilstanden på nytt når den er endret utenfra.
 */
export function lagPanel(panel: HTMLElement, t: Tilstand, vedEndring: () => void): () => void {
  panel.innerHTML = `
    <header>
      <h1 class="skjult">Leiligheter nær hverandre</h1>
      <p class="antall" role="status"></p>
    </header>
    <div class="avstand">
      <label for="avstand">Avstand i luftlinje <output for="avstand"></output></label>
      <input id="avstand" type="range" min="0" max="1000" step="50" />
    </div>
    ${filterHtml('stor', 'Stor leilighet')}
    ${filterHtml('liten', 'Liten leilighet')}
    <label class="avkryss"><input type="checkbox" id="uten-par" /> Vis også de uten par</label>
    <p id="uten-plassering" class="hint" hidden></p>
    <div class="handlinger">
      <button type="button" class="knapp" id="aapne-annonser">Annonser: legg til og endre</button>
      <button type="button" class="lett" id="nullstill">Tilbake til startverdiene</button>
      <button type="button" class="lett" id="kopier">Kopier lenke med filtrene</button>
      <button type="button" class="lett" id="kopier-enkel">Kopier lenke til enkel visning</button>
    </div>
    <button type="button" id="lukk">Vis kartet</button>`

  const avstand = panel.querySelector<HTMLInputElement>('#avstand')!
  const avstandUt = panel.querySelector('output')!
  const visAvstand = () => {
    avstand.value = String(t.maksAvstand)
    const tekst = t.maksAvstand === 0 ? 'Samme bygg' : `Høyst ${avstandTekst(t.maksAvstand)}`
    avstandUt.textContent = tekst
    avstand.setAttribute('aria-valuetext', tekst)
  }
  avstand.addEventListener('input', () => {
    t.maksAvstand = Number(avstand.value)
    visAvstand()
    vedEndring()
  })

  const utenPar = panel.querySelector<HTMLInputElement>('#uten-par')!
  utenPar.addEventListener('change', () => {
    t.visUtenPar = utenPar.checked
    vedEndring()
  })

  const filtre = (['stor', 'liten'] as const).map((type) =>
    kobleFilter(panel.querySelector<HTMLElement>(`[data-filter="${type}"]`)!, () => t[type], vedEndring),
  )

  const visAlt = () => {
    visAvstand()
    utenPar.checked = t.visUtenPar
    for (const vis of filtre) vis()
  }
  visAlt()
  return visAlt
}

function kobleFilter(rot: HTMLElement, f: () => Filter, vedEndring: () => void): () => void {
  const felter = [...rot.querySelectorAll<HTMLInputElement>('[data-felt]')].map((felt) => {
    const omraade = (): Omraade => f()[felt.dataset.felt as 'kvm' | 'pris']
    const ende = felt.dataset.ende as 'fra' | 'til'
    const skriv = () => {
      const v = omraade()[ende]
      felt.value = v === null ? '' : formaterTall(v)
    }
    felt.addEventListener('input', () => {
      omraade()[ende] = lesTall(felt.value)
      vedEndring()
    })
    felt.addEventListener('blur', skriv)
    return skriv
  })

  const knapper = rot.querySelectorAll<HTMLButtonElement>('[data-soverom]')
  const krav = rot.querySelector('select')!
  const ukjentRad = rot.querySelector<HTMLElement>('[data-ukjent-rad]')!
  const ukjent = rot.querySelector<HTMLInputElement>('[data-ukjent]')!

  const buss = rot.querySelector<HTMLSelectElement>('[data-buss]')

  const visValg = () => {
    for (const k of knapper) k.setAttribute('aria-pressed', String(Number(k.dataset.soverom) === f().minSoverom))
    krav.value = f().parkering
    ukjent.checked = f().visUkjentParkering
    ukjentRad.hidden = f().parkering === 'alle'
    if (buss) buss.value = String(f().maksBuss ?? '')
  }
  const endre = (gjor: () => void) => () => {
    gjor()
    visValg()
    vedEndring()
  }
  for (const k of knapper) k.addEventListener('click', endre(() => (f().minSoverom = Number(k.dataset.soverom))))
  krav.addEventListener('change', endre(() => (f().parkering = krav.value as ParkeringKrav)))
  ukjent.addEventListener('change', endre(() => (f().visUkjentParkering = ukjent.checked)))

  buss?.addEventListener('change', endre(() => (f().maksBuss = buss.value ? Number(buss.value) : null)))

  return () => {
    for (const skriv of felter) skriv()
    visValg()
  }
}
