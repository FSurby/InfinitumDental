const LORENSKOG = '3222'

export interface Adressetreff {
  adresse: string
  lat: number
  lon: number
}

async function sok(parametre: Record<string, string>): Promise<Adressetreff[]> {
  const p = new URLSearchParams({ kommunenummer: LORENSKOG, treffPerSide: '8', ...parametre })
  const svar = await fetch(`https://ws.geonorge.no/adresser/v1/sok?${p}`)
  if (!svar.ok) throw new Error(`Kartverket svarte ${svar.status}`)
  const data = (await svar.json()) as {
    adresser: { adressetekst: string; representasjonspunkt: { lat: number; lon: number } }[]
  }
  const rund = (n: number) => Math.round(n * 1e6) / 1e6
  return data.adresser.map((a) => ({
    adresse: a.adressetekst,
    lat: rund(a.representasjonspunkt.lat),
    lon: rund(a.representasjonspunkt.lon),
  }))
}

/** Nøyaktig treff gir ett svar. Ellers gis forslag som brukeren må velge mellom. */
export async function finnAdresse(gateadresse: string): Promise<{ treff: Adressetreff | null; forslag: Adressetreff[] }> {
  const lik = (await sok({ adressetekst: gateadresse })).filter(
    (a) => a.adresse.toLowerCase() === gateadresse.toLowerCase(),
  )
  if (lik[0]) return { treff: lik[0], forslag: [] }
  return { treff: null, forslag: await sok({ sok: gateadresse, fuzzy: 'true' }) }
}
