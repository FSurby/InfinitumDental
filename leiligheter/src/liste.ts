import type { Par } from './typer'
import { esc, kroner, parAvstand, samledeFelleskostnader, samletPris, samletVedKjopTekst } from './visning'

export const parNokkel = (p: Par) => `${p.stor.id}-${p.liten.id}`

export function listeHtml(par: Par[], valgt: string | null): string {
  return par
    .map((p) => {
      const felles = samledeFelleskostnader(p)
      const uavklart = p.stor.parkering === 'ukjent' || p.liten.parkering === 'ukjent'
      return `<li><button type="button" class="rad-par" data-par="${parNokkel(p)}"${parNokkel(p) === valgt ? ' aria-current="true"' : ''}>
        <strong>${kroner(samletPris(p))}</strong>
        <span class="avst">${parAvstand(p)}</span>
        <span class="bolig stor"><i class="prove" aria-hidden="true"></i><span><span class="skjult">Stor: </span>${esc(p.stor.adresse)}</span></span>
        <span class="bolig liten"><i class="prove" aria-hidden="true"></i><span><span class="skjult">Liten: </span>${esc(p.liten.adresse)}</span></span>
        ${samletVedKjopTekst(p) === null ? '' : `<span class="maaned">Betales ved kjøp: ${samletVedKjopTekst(p)}</span>`}
        <span class="maaned">Felleskostnader: ${felles === null ? 'ukjent' : `${kroner(felles)}/md.`}</span>
        ${uavklart ? '<span class="maaned parkering ukjent">Parkering må avklares</span>' : ''}
      </button></li>`
    })
    .join('')
}
