import { finnesFraFor, finnkode, gateadresse, hentEndringer, iDag, lagreEndring, tilFil } from './annonser'
import { formaterTall, lesTall } from './format'
import { finnAdresse, type Adressetreff } from './kartverket'
import type { Eierform, Leilighet, Parkering } from './typer'
import { dato, esc, kroner } from './visning'

const TALLFELT = [
  ['kvm', 'Størrelse, m²'],
  ['soverom', 'Soverom'],
  ['totalpris', 'Totalpris, kr'],
  ['fellesgjeld', 'Fellesgjeld, kr'],
  ['felleskostnader', 'Felleskostnader per måned, kr'],
  ['etasje', 'Etasje'],
] as const

const PARKERING: [Parkering, string][] = [
  ['ukjent', 'Ukjent'],
  ['ja', 'Har plass'],
  ['kan_kjopes', 'Plass kan kjøpes'],
  ['nei', 'Ikke parkering'],
]

const EIERFORM: [Eierform, string][] = [
  ['ukjent', 'Ukjent'],
  ['selveier', 'Selveier'],
  ['andel', 'Andel (borettslag)'],
]

/** Vinduet der annonser legges til, rettes, merkes som solgt og lastes ned. */
export function lagAnnonsepanel(hent: () => Leilighet[], vedLagret: () => void) {
  const vindu = document.createElement('dialog')
  vindu.id = 'annonser'
  vindu.setAttribute('aria-label', 'Annonser')
  document.body.append(vindu)

  function visOversikt(melding = '') {
    const alle = hent()
    const antallEndret = hentEndringer().length
    vindu.innerHTML = `
      <header><h2>${alle.length} annonser</h2><button type="button" class="lett" data-gjor="lukk">Lukk</button></header>
      <p role="status" class="melding" ${melding ? '' : 'hidden'}>${esc(melding)}</p>
      <div class="handlinger">
        <button type="button" class="knapp" data-gjor="ny">Legg til annonse</button>
        <button type="button" class="lett" data-gjor="last-ned">Last ned leiligheter.json</button>
      </div>
      ${antallEndret ? `<p class="hint">${antallEndret === 1 ? 'Én annonse er endret' : `${antallEndret} annonser er endret`} i denne nettleseren. Andre ser ikke endringene før filen er lastet ned og lagt ut på siden.</p>` : ''}
      <ul>${[...alle]
        .sort((a, b) => Number(a.solgt) - Number(b.solgt) || a.adresse.localeCompare(b.adresse, 'nb') || a.id - b.id)
        .map(
          (l) => `<li${l.solgt ? ' class="solgt"' : ''}>
            <div><strong>${esc(l.adresse)}</strong>${l.solgt ? ' <b>Solgt</b>' : ''}<br />
            ${l.kvm === null ? 'Ukjent størrelse' : `${l.kvm} m²`}, ${l.totalpris === null ? 'ukjent pris' : kroner(l.totalpris)}
            ${l.lat === null ? '<br /><b>Mangler plassering</b>' : ''}
            <br /><span class="hint">Sjekket ${dato(l.sistSjekket)}</span></div>
            <button type="button" class="lett" data-gjor="rett" data-id="${l.id}" aria-label="Endre ${esc(l.adresse)}">Endre</button>
          </li>`,
        )
        .join('')}</ul>`
    vindu.scrollTop = 0
  }

  function visSkjema(l: Leilighet | null) {
    vindu.innerHTML = `
      <header><h2>${l ? 'Endre annonse' : 'Legg til annonse'}</h2><button type="button" class="lett" data-gjor="oversikt">Tilbake</button></header>
      <form novalidate>
        <label>Lenke til annonsen på FINN<input name="finn" type="url" inputmode="url" autocomplete="off" value="${esc(l?.finn ?? '')}" /></label>
        <label>Adresse<input name="adresse" autocomplete="off" value="${esc(l?.adresse ?? '')}" /></label>
        ${TALLFELT.map(([felt, navn]) => `<label class="kort-felt">${navn}<input name="${felt}" inputmode="numeric" autocomplete="off" placeholder="Ukjent" value="${l?.[felt] == null ? '' : formaterTall(l[felt])}" /></label>`).join('')}
        <label class="kort-felt">Eierform<select name="eierform">${EIERFORM.map(([v, t]) => `<option value="${v}"${v === (l?.eierform ?? 'ukjent') ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="kort-felt">Parkering<select name="parkering">${PARKERING.map(([v, t]) => `<option value="${v}"${v === (l?.parkering ?? 'ukjent') ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <p class="hint">La felt stå tomme hvis du ikke vet.</p>
        <div class="adressevalg" hidden></div>
        <p role="alert" class="melding" hidden></p>
        <button type="submit" class="knapp">${l ? 'Lagre som sjekket i dag' : 'Lagre'}</button>
        ${l ? `<button type="button" class="lett" data-gjor="solgt">${l.solgt ? 'Merk som til salgs igjen' : 'Merk som solgt'}</button>` : ''}
      </form>`
    vindu.scrollTop = 0

    const skjema = vindu.querySelector('form')!
    const verdi = (navn: string) => (skjema.elements.namedItem(navn) as HTMLInputElement | HTMLSelectElement).value.trim()
    const melding = skjema.querySelector<HTMLElement>('.melding')!
    const si = (tekst: string) => {
      melding.textContent = tekst
      melding.hidden = !tekst
    }
    const adressevalg = skjema.querySelector<HTMLElement>('.adressevalg')!
    /** Gjelder bare for adressen den ble valgt for. */
    let valgtSted: { for: string; sted: Adressetreff | null } | null = null

    const lagre = (ny: Leilighet, tekst: string) => {
      try {
        lagreEndring(ny)
      } catch {
        si('Nettleseren lot meg ikke lagre. Er du i et privat vindu?')
        return
      }
      vedLagret()
      const mangler = [
        ny.kvm === null && 'størrelse',
        ny.soverom === null && 'soverom',
        ny.totalpris === null && 'totalpris',
        ny.lat === null && 'plassering',
      ].filter(Boolean)
      visOversikt(
        mangler.length && !ny.solgt ? `${tekst} Mangler ${mangler.join(', ')}, og vises kanskje ikke på kartet.` : tekst,
      )
    }

    skjema.querySelector('[data-gjor=solgt]')?.addEventListener('click', () => {
      const solgt = !l!.solgt
      lagre({ ...l!, solgt, sistSjekket: iDag() }, `${l!.adresse} er merket som ${solgt ? 'solgt' : 'til salgs'}.`)
    })

    skjema.addEventListener('submit', async (e) => {
      e.preventDefault()
      si('')
      const adresse = verdi('adresse')
      const finn = verdi('finn')
      if (!finnkode(finn)) return si('Lenken må være til en annonse på finn.no.')
      if (!adresse) return si('Skriv inn adressen.')

      const gjeld = lesTall(verdi('fellesgjeld'))
      const total = lesTall(verdi('totalpris'))
      if (gjeld !== null && total !== null && gjeld > total) return si('Fellesgjelden kan ikke være høyere enn totalprisen.')

      const alle = hent()
      const fraFor = l ?? finnesFraFor({ adresse, finn }, alle)
      const gate = gateadresse(adresse)
      let sted: { lat: number | null; lon: number | null } = { lat: null, lon: null }
      if (valgtSted?.for === gate) {
        if (valgtSted.sted) sted = valgtSted.sted
      } else if (fraFor?.lat != null && gateadresse(fraFor.adresse) === gate) {
        sted = fraFor
      } else {
        const knapp = skjema.querySelector<HTMLButtonElement>('[type=submit]')!
        knapp.disabled = true
        try {
          const { treff, forslag } = await finnAdresse(gate)
          if (!treff) return spor(gate, forslag)
          sted = treff
        } catch (feil) {
          console.error(feil)
          si('Fikk ikke kontakt med Kartverket. Prøv igjen, eller lagre uten plassering.')
          return spor(gate, [])
        } finally {
          knapp.disabled = false
        }
      }

      const skrevet = {
        adresse,
        finn,
        eierform: verdi('eierform') as Eierform,
        parkering: verdi('parkering') as Parkering,
        ...(Object.fromEntries(TALLFELT.map(([felt]) => [felt, lesTall(verdi(felt))])) as Pick<
          Leilighet,
          (typeof TALLFELT)[number][0]
        >),
      }
      const plass = {
        lat: sted.lat,
        lon: sted.lon,
        omtrentligPlassering: sted === fraFor ? fraFor.omtrentligPlassering : false,
        sistSjekket: iDag(),
      }
      if (fraFor && !l) {
        // Fantes fra før: et tomt felt i skjemaet skal ikke slette det vi vet.
        const kjent = Object.fromEntries(
          Object.entries(skrevet).filter(([, v]) => v !== null && v !== 'ukjent'),
        ) as Partial<Leilighet>
        const oppdatert = { ...fraFor, ...kjent, ...plass, solgt: false }
        const pris =
          fraFor.totalpris === oppdatert.totalpris
            ? 'Prisen er den samme.'
            : `Prisen er endret fra ${kroner(fraFor.totalpris)} til ${kroner(oppdatert.totalpris)}.`
        return lagre(oppdatert, `${adresse} fantes fra før og er oppdatert. ${pris}`)
      }
      const id = l?.id ?? Math.max(0, ...alle.map((a) => a.id)) + 1
      lagre({ id, ...skrevet, ...plass, solgt: l?.solgt ?? false }, `${adresse} er lagret.`)
    })

    /** Vi gjetter ikke på plasseringen. Brukeren velger. */
    function spor(gate: string, forslag: Adressetreff[]) {
      adressevalg.hidden = false
      adressevalg.innerHTML = `<p><b>Fant ikke «${esc(gate)}» i Lørenskog.</b>${forslag.length ? ' Mente du en av disse?' : ''}</p>`
      const valg = (tekst: string, velg: () => void) => {
        const k = document.createElement('button')
        k.type = 'button'
        k.className = 'lett'
        k.textContent = tekst
        k.addEventListener('click', () => {
          velg()
          adressevalg.hidden = true
          skjema.requestSubmit()
        })
        adressevalg.append(k)
      }
      for (const sted of forslag) {
        valg(sted.adresse, () => {
          ;(skjema.elements.namedItem('adresse') as HTMLInputElement).value = sted.adresse
          valgtSted = { for: gateadresse(sted.adresse), sted }
        })
      }
      valg('Lagre uten plassering', () => (valgtSted = { for: gate, sted: null }))
      adressevalg.scrollIntoView({ block: 'nearest' })
    }
  }

  function lastNed() {
    const url = URL.createObjectURL(new Blob([tilFil(hent())], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'leiligheter.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  vindu.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-gjor]')
    if (!k) return
    if (k.dataset.gjor === 'lukk') vindu.close()
    if (k.dataset.gjor === 'oversikt') visOversikt()
    if (k.dataset.gjor === 'ny') visSkjema(null)
    if (k.dataset.gjor === 'last-ned') lastNed()
    if (k.dataset.gjor === 'rett') visSkjema(hent().find((l) => l.id === Number(k.dataset.id)) ?? null)
  })

  return {
    aapne() {
      visOversikt()
      vindu.showModal()
    },
    rett(id: number) {
      visSkjema(hent().find((l) => l.id === id) ?? null)
      vindu.showModal()
    },
  }
}
