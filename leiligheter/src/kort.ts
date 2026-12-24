import type { Leilighet, Par, Type } from './typer'
import {
  esc, finnLenke, gangrute, kroner, parAvstand, parkeringTekst, samledeFelleskostnader, samletPris,
} from './visning'

const dato = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function leilighetHtml(l: Leilighet, type: Type): string {
  const fakta = [
    l.kvm === null ? 'Ukjent størrelse' : `${l.kvm}\u00a0m²`,
    l.soverom === null ? 'ukjent antall soverom' : `${l.soverom}\u00a0soverom`,
    l.etasje === null ? '' : `${l.etasje}.\u00a0etasje`,
  ].filter(Boolean)
  const lenke = finnLenke(l)
  return `
    <section class="bolig ${type}">
      <h2><span class="prove" aria-hidden="true"></span>${type === 'stor' ? 'Stor' : 'Liten'}</h2>
      <p class="adresse">${esc(l.adresse)}</p>
      <p>${fakta.join(', ')}</p>
      <p class="pris">${kroner(l.totalpris)}</p>
      <p>Felles: ${l.felleskostnader === null ? 'ukjent' : `${kroner(l.felleskostnader)}/md.`}</p>
      <p class="parkering ${l.parkering}">${parkeringTekst[l.parkering]}</p>
      <p class="hint">Sjekket ${dato.format(new Date(l.sistSjekket)).replaceAll(' ', '\u00a0')}</p>
      ${l.omtrentligPlassering ? '<p class="hint">Omtrentlig plassering</p>' : ''}
      ${lenke ? `<a class="knapp" href="${esc(lenke)}" target="_blank" rel="noopener noreferrer" aria-label="Se bilder på FINN av ${esc(l.adresse)}">Se bilder på FINN</a>` : ''}
    </section>`
}

const LUKK = '<button type="button" class="lett" data-lukk>Lukk</button>'

export interface Blaing {
  /** Hva det blas mellom. */
  type: Type
  nr: number
  av: number
}

export function parKort(par: Par, bla: Blaing): string {
  const hva = bla.type === 'stor' ? 'store' : 'små'
  return `
    <header class="kort-topp">
      ${
        bla.av > 1
          ? `<button type="button" class="lett" data-bla="-1">Forrige</button>
             <p>${bla.nr} av ${bla.av} ${hva}</p>
             <button type="button" class="lett" data-bla="1">Neste</button>`
          : '<p>Ett par</p>'
      }
      ${LUKK}
    </header>
    <dl class="samlet">
      <div><dt>Samlet pris</dt><dd>${kroner(samletPris(par))}</dd></div>
      <div><dt>Felleskostnader per måned</dt><dd>${kroner(samledeFelleskostnader(par))}</dd></div>
      <div><dt>Avstand i luftlinje</dt><dd>${parAvstand(par)}</dd></div>
    </dl>
    <div class="boliger">${leilighetHtml(par.stor, 'stor')}${leilighetHtml(par.liten, 'liten')}</div>
    ${par.avstand < 1 ? '' : `<a class="gangrute" href="${esc(gangrute(par.stor, par.liten))}" target="_blank" rel="noopener noreferrer">Se gangruten i Google Maps</a>`}`
}

export function enkeltKort(l: Leilighet, type: Type): string {
  const partner = type === 'stor' ? 'liten' : 'stor'
  return `
    <header class="kort-topp"><p>Ingen ${partner} leilighet nær nok</p>${LUKK}</header>
    <div class="boliger">${leilighetHtml(l, type)}</div>`
}
