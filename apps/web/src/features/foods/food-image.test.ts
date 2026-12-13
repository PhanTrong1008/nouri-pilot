import type { FoodSearchResult } from '@nouri-pilot/contracts'
import { describe, expect, it } from 'vitest'
import { CURATED_PHOTOS, foodImage } from '@/features/foods/food-image'

/** A search result with this identity; the name and values play no part in the picture. */
function result(
  externalId: string | null,
  category: FoodSearchResult['category'],
  source: FoodSearchResult['source'] = 'usda',
  imageUrl: string | null = null,
): FoodSearchResult {
  return {
    source,
    externalId,
    name: 'Any name',
    category,
    brand: null,
    imageUrl,
    basis: { amount: 100, unit: 'g' },
    nutrients: { energyKcal: null, proteinG: null, carbohydrateG: null, fatG: null },
  }
}

const COCA_COLA_PHOTO =
  'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.200.jpg'

describe('foodImage', () => {
  it('shows a listed record its curated photo, as an illustration (2709215, Apple, raw)', () => {
    expect(foodImage(result('2709215', 'fruit'))).toEqual({
      kind: 'illustration',
      url: expect.stringMatching(/apple-red.*\.webp$/),
      category: 'fruit',
    })
  })

  it.each([
    ['a look-alike the photo would misstate (1750342, granny smith: green)', '1750342'],
    ['another preparation (168883, glutinous rice, uncooked)', '168883'],
    ['a record without an id', null],
  ])('keeps the category icon for %s', (_case, externalId) => {
    expect(foodImage(result(externalId, 'fruit'))).toEqual({
      kind: 'placeholder',
      category: 'fruit',
    })
  })

  it('reads FDC ids only from USDA foods', () => {
    expect(foodImage(result('2709215', null, 'open_food_facts'))).toEqual({
      kind: 'placeholder',
      category: null,
    })
  })

  it('shows a product its own photo, as a product (5449000054227, Coca-Cola)', () => {
    expect(foodImage(result('5449000054227', null, 'open_food_facts', COCA_COLA_PHOTO))).toEqual({
      kind: 'product',
      url: COCA_COLA_PHOTO,
      category: null,
    })
  })

  it("prefers a food's own photo to a curated one (hand-made)", () => {
    expect(foodImage(result('2709215', 'fruit', 'usda', COCA_COLA_PHOTO))).toMatchObject({
      kind: 'product',
      url: COCA_COLA_PHOTO,
    })
  })

  it('lists each FDC id under one photo only', () => {
    const ids = CURATED_PHOTOS.flatMap(({ fdcIds }) => fdcIds)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
