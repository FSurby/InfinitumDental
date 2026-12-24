import { bussNaer, gangtid } from './buss'
import type { Leilighet, Par, Type } from './typer'
import {
  dato, esc, finnLenke, gangrute, kroner, parAvstand, parkeringTekst, samledeFelleskostnader, samletPris,
  samletVedKjopTekst, vedKjop,
} from './visning'

const EIERFORM = { selveier: 'Selveier', andel: 'Andelsleilighet', ukjent: 'Eierform: ukjent' }

/** Når det ikke er noen kjent fellesgjeld å trekke fra. */
function eierTekst(l: Leilighet): string {
  const navn = EIERFORM[l.eierform ?? 'ukjent']
  if (l.fellesgjeld === 0) return `${navn}, ingen fellesgjeld`
  return l.eierform === 'andel' ? `${navn}, fellesgjeld ukjent` : navn
}

function prisHtml(l: Leilighet): string {
  const kontant = vedKjop(l)
  if (!l.fellesgjeld || kontant === null) {
    return `<p class="pris">Totalt: ${kroner(l.totalpris)}</p>
      <p>${eierTekst(l)}</p>`
  }
  return `<p class="pris">Ved kjøp: ${kroner(kontant)}</p>
      <p>${EIERFORM[l.eierform ?? 'ukjent']}</p>
      <p>Fellesgjeld: ${kroner(l.fellesgjeld)}</p>
      <p>Totalt: ${kroner(l.totalpris)}</p>`
}

function leilighetHtml(l: Leilighet, type: Type, kanEndres = true): string {
  const fakta = [
    l.kvm === null ? 'Ukjent størrelse' : `${l.kvm}\u00a0m²`,
    l.soverom === null ? 'ukjent antall soverom' : `${l.soverom}\u00a0soverom`,
    l.etasje === null ? '' : `${l.etasje}.\u00a0etasje`,
  ].filter(Boolean)
  const lenke = finnLenke(l)
  return `
    <section class="bolig ${type}">
      <h2><span class="prove" aria-hidden="true"></span>${type === 'stor' ? 'Stor' : 'Liten'}
        ${kanEndres ? `<button type="button" class="lenke" data-rett="${l.id}" aria-label="Endre ${esc(l.adresse)}">Endre</button>` : ''}</h2>
      <p class="adresse">${esc(l.adresse)}</p>
      <p>${fakta.join(', ')}</p>
      ${prisHtml(l)}
      <p>Felles: ${l.felleskostnader === null ? 'ukjent' : `${kroner(l.felleskostnader)}/md.`}</p>
      <p class="parkering ${l.parkering}">${parkeringTekst[l.parkering]}</p>
      <p class="hint">Sjekket ${dato(l.sistSjekket)}</p>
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

/** Rød prikk, som på kartet. */
const bussHtml = (liten: Leilighet) =>
  `<dl class="busser">${bussNaer(liten)
    .map(
      (b) => `<div><dt><i class="bussprikk" aria-hidden="true"></i>Buss ${b.holdeplass.linjer.join(' og ')}, ${esc(b.holdeplass.navn)}</dt><dd>${gangtid(b.avstand)}\u00a0min, ${Math.round(b.avstand)}\u00a0m</dd></div>`,
    )
    .join('')}</dl>`

const innhold = (par: Par, kanEndres: boolean) => `
    <dl class="samlet">
      <div><dt>Samlet pris</dt><dd>${kroner(samletPris(par))}</dd></div>
      ${samletVedKjopTekst(par) === null ? '' : `<div><dt>Betales ved kjøp</dt><dd>${samletVedKjopTekst(par)}</dd></div>`}
      <div><dt>Felleskostnader per måned</dt><dd>${kroner(samledeFelleskostnader(par))}</dd></div>
      <div><dt>Avstand i luftlinje</dt><dd>${parAvstand(par)}</dd></div>
    </dl>
    ${bussHtml(par.liten)}
    <div class="boliger">${leilighetHtml(par.stor, 'stor', kanEndres)}${leilighetHtml(par.liten, 'liten', kanEndres)}</div>
    ${par.avstand < 1 ? '' : `<a class="gangrute" href="${esc(gangrute(par.stor, par.liten))}" target="_blank" rel="noopener noreferrer">Se gangruten i Google Maps</a>`}`

/** Kortet i den enkle visningen: blar gjennom alle parene. */
export const enkelKort = (par: Par, nr: number, av: number) => `
    <header class="kort-topp stor-bla">
      <button type="button" class="knapp" data-bla="-1">Forrige</button>
      <p>Par ${nr} av ${av}</p>
      <button type="button" class="knapp" data-bla="1">Neste</button>
    </header>${innhold(par, false)}`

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
    </header>${innhold(par, true)}`
}

export function enkeltKort(l: Leilighet, type: Type): string {
  const partner = type === 'stor' ? 'liten' : 'stor'
  return `
    <header class="kort-topp"><p>Ingen ${partner} leilighet nær nok</p>${LUKK}</header>
    ${type === 'liten' ? bussHtml(l) : ''}
    <div class="boliger">${leilighetHtml(l, type)}</div>`
}
