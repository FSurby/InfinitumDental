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

/** Bygger panelet én gang. Hver kontroll endrer bare sitt eget felt i tilstanden. */
export function lagPanel(panel: HTMLElement, t: Tilstand, vedEndring: () => void) {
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
    <button type="button" id="lukk">Vis kartet</button>`

  const avstand = panel.querySelector<HTMLInputElement>('#avstand')!
  const avstandUt = panel.querySelector('output')!
  avstand.value = String(t.maksAvstand)
  const visAvstand = () => {
    const tekst = t.maksAvstand === 0 ? 'Samme bygg' : `Høyst ${avstandTekst(t.maksAvstand)}`
    avstandUt.textContent = tekst
    avstand.setAttribute('aria-valuetext', tekst)
  }
  visAvstand()
  avstand.addEventListener('input', () => {
    t.maksAvstand = Number(avstand.value)
    visAvstand()
    vedEndring()
  })

  const utenPar = panel.querySelector<HTMLInputElement>('#uten-par')!
  utenPar.checked = t.visUtenPar
  utenPar.addEventListener('change', () => {
    t.visUtenPar = utenPar.checked
    vedEndring()
  })

  for (const type of ['stor', 'liten'] as const) {
    kobleFilter(panel.querySelector<HTMLElement>(`[data-filter="${type}"]`)!, t[type], vedEndring)
  }
}

function kobleFilter(rot: HTMLElement, f: Filter, vedEndring: () => void) {
  for (const felt of rot.querySelectorAll<HTMLInputElement>('[data-felt]')) {
    const omraade: Omraade = f[felt.dataset.felt as 'kvm' | 'pris']
    const ende = felt.dataset.ende as 'fra' | 'til'
    const skriv = () => {
      const v = omraade[ende]
      felt.value = v === null ? '' : formaterTall(v)
    }
    skriv()
    felt.addEventListener('input', () => {
      omraade[ende] = lesTall(felt.value)
      vedEndring()
    })
    felt.addEventListener('blur', skriv)
  }

  const knapper = rot.querySelectorAll<HTMLButtonElement>('[data-soverom]')
  const visSoverom = () => {
    for (const k of knapper) k.setAttribute('aria-pressed', String(Number(k.dataset.soverom) === f.minSoverom))
  }
  visSoverom()
  for (const k of knapper) {
    k.addEventListener('click', () => {
      f.minSoverom = Number(k.dataset.soverom)
      visSoverom()
      vedEndring()
    })
  }

  const krav = rot.querySelector('select')!
  const ukjentRad = rot.querySelector<HTMLElement>('[data-ukjent-rad]')!
  const ukjent = rot.querySelector<HTMLInputElement>('[data-ukjent]')!
  krav.value = f.parkering
  ukjent.checked = f.visUkjentParkering
  const visUkjentRad = () => (ukjentRad.hidden = f.parkering === 'alle')
  visUkjentRad()
  krav.addEventListener('change', () => {
    f.parkering = krav.value as ParkeringKrav
    visUkjentRad()
    vedEndring()
  })
  ukjent.addEventListener('change', () => {
    f.visUkjentParkering = ukjent.checked
    vedEndring()
  })
}
