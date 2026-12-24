const tall = new Intl.NumberFormat('nb-NO')
const mill = new Intl.NumberFormat('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const formaterTall = (n: number) => tall.format(n)
export const kortPris = (n: number | null) =>
  n === null ? 'ukjent pris' : `${mill.format(n / 1_000_000)} mill.`
export const antall = (n: number, en: string, flere: string) => `${n} ${n === 1 ? en : flere}`
export const avstandTekst = (m: number) => (m === 0 ? 'Samme bygg' : `${formaterTall(m)} meter`)

/** «8 000 000» → 8000000. Tomt felt betyr ingen grense. */
export function lesTall(tekst: string): number | null {
  const siffer = tekst.replace(/\D/g, '')
  return siffer === '' ? null : Number(siffer)
}
