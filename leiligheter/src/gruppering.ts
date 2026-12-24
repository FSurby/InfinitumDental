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

export const dekker = <T>(a: Boks<T>, b: Boks<T>) =>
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

/**
 * Holder de faste merkene synlige: alt som dekker dem, flyttes rett over.
 * Flyttede merker som da dekker hverandre, slås sammen.
 */
export function gjorPlass<T>(
  bokser: Boks<T>[],
  faste: Boks<T>[],
  gruppeStorrelse: { bredde: number; hoyde: number },
): Boks<T>[] {
  let ut = bokser
  for (let runde = 0; runde < 5; runde++) {
    let flyttet = false
    ut = ut.map((b) => {
      const hinder = faste.find((f) => dekker(b, f))
      if (!hinder) return b
      flyttet = true
      return { ...b, y: hinder.y - hinder.hoyde - LUFT }
    })
    if (!flyttet) break
    ut = grupper(ut, gruppeStorrelse)
  }
  return ut
}
