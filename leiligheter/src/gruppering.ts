/** Slår sammen merker som ville dekket hverandre på skjermen. */
export interface Boks<T> {
  /** Bunnpunktet midt på, i piksler. */
  x: number
  y: number
  bredde: number
  hoyde: number
  innhold: T[]
}

const LUFT = 4

const dekker = <T>(a: Boks<T>, b: Boks<T>) =>
  Math.abs(a.x - b.x) < (a.bredde + b.bredde) / 2 + LUFT &&
  a.y - a.hoyde < b.y + LUFT &&
  b.y - b.hoyde < a.y + LUFT

export function grupper<T>(
  bokser: Boks<T>[],
  gruppeStorrelse: { bredde: number; hoyde: number },
): Boks<T>[] {
  const ut = [...bokser]
  let endret = true
  while (endret) {
    endret = false
    ytre: for (let i = 0; i < ut.length; i++) {
      for (let j = i + 1; j < ut.length; j++) {
        const a = ut[i]!
        const b = ut[j]!
        if (!dekker(a, b)) continue
        const na = a.innhold.length
        const nb = b.innhold.length
        ut[i] = {
          x: (a.x * na + b.x * nb) / (na + nb),
          y: (a.y * na + b.y * nb) / (na + nb),
          ...gruppeStorrelse,
          innhold: [...a.innhold, ...b.innhold],
        }
        ut.splice(j, 1)
        endret = true
        break ytre
      }
    }
  }
  return ut
}
