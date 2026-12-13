/** Grams per mass unit. Ounce and pound are avoirdupois (exact by definition). */
export const GRAMS_PER_MASS_UNIT = {
  mg: 0.001,
  g: 1,
  kg: 1000,
  oz: 28.349523125,
  lb: 453.59237,
} as const

/**
 * Millilitres per volume unit. Household measures (cup, tbsp, fl oz) are deliberately absent:
 * nutrition labels and recipes define them differently (a US label cup is 240 ml, a customary cup
 * 236.6 ml), so they are modelled as servings with an explicit gram weight instead.
 */
export const MILLILITERS_PER_VOLUME_UNIT = {
  ml: 1,
  l: 1000,
} as const

export const KILOJOULES_PER_KILOCALORIE = 4.184

export type MassUnit = keyof typeof GRAMS_PER_MASS_UNIT
export type VolumeUnit = keyof typeof MILLILITERS_PER_VOLUME_UNIT
/** Unit of a provider's reference quantity. `serving` is a provider-defined portion. */
export type QuantityUnit = MassUnit | VolumeUnit | 'serving'

export function isMassUnit(unit: QuantityUnit): unit is MassUnit {
  return Object.hasOwn(GRAMS_PER_MASS_UNIT, unit)
}

export function isVolumeUnit(unit: QuantityUnit): unit is VolumeUnit {
  return Object.hasOwn(MILLILITERS_PER_VOLUME_UNIT, unit)
}
