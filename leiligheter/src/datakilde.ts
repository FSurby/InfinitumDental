import type { Leilighet } from './typer'

/** Alt resten av koden vet om hvor annonsene kommer fra. En godkjent kilde kan kobles til her. */
export interface Datakilde {
  hent(): Promise<Leilighet[]>
}

export class FilKilde implements Datakilde {
  constructor(private readonly url = `${import.meta.env.BASE_URL}leiligheter.json`) {}

  async hent(): Promise<Leilighet[]> {
    const svar = await fetch(this.url)
    if (!svar.ok) throw new Error(`Kunne ikke lese ${this.url} (${svar.status})`)
    return svar.json()
  }
}
