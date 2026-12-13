import { describe, expect, it } from 'vitest'
import { totalNutrition } from './meal-rules'

type Nutrients = Parameters<typeof totalNutrition>[0][number]

/** An item whose nutrients are unknown unless `known` gives them. */
const item = (known: Partial<Nutrients> = {}): Nutrients => ({
  energyKcal: null,
  proteinG: null,
  carbohydrateG: null,
  fatG: null,
  ...known,
})

describe('totalNutrition', () => {
  it('gives four zero totals for an empty list', () => {
    const zero = { sum: 0, unknownItems: 0 }

    expect(totalNutrition([])).toEqual({
      energyKcal: zero,
      proteinG: zero,
      carbohydrateG: zero,
      fatG: zero,
    })
  })

  it('counts unknown values instead of adding them as 0', () => {
    const items = [item({ energyKcal: 100 }), item(), item({ energyKcal: 50 })]

    expect(totalNutrition(items).energyKcal).toEqual({ sum: 150, unknownItems: 1 })
  })

  it('sums nothing when every value is unknown', () => {
    expect(totalNutrition([item(), item()]).energyKcal).toEqual({ sum: 0, unknownItems: 2 })
  })

  it('adds decimals exactly', () => {
    const energy = (values: number[]) =>
      totalNutrition(values.map((energyKcal) => item({ energyKcal }))).energyKcal.sum
    const protein = (values: number[]) =>
      totalNutrition(values.map((proteinG) => item({ proteinG }))).proteinG.sum

    expect(energy([0.1, 0.2])).toBe(0.3)
    expect(protein([33.333, 33.333, 33.333])).toBe(99.999)
    expect(energy([100.55, 200.45])).toBe(301)
  })

  it('totals each nutrient on its own', () => {
    const totals = totalNutrition([item({ energyKcal: null, proteinG: 5 })])

    expect(totals.energyKcal).toEqual({ sum: 0, unknownItems: 1 })
    expect(totals.proteinG).toEqual({ sum: 5, unknownItems: 0 })
  })
})
