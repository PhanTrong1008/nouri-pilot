import { Center, Image } from '@mantine/core'
import type { FoodCategory } from '@nouri-pilot/contracts'
import {
  Apple,
  Baby,
  Bean,
  Beef,
  Candy,
  Carrot,
  CookingPot,
  Croissant,
  CupSoda,
  Droplet,
  Drumstick,
  Egg,
  Fish,
  Leaf,
  type LucideIcon,
  Milk,
  Popcorn,
  Utensils,
  Wheat,
} from 'lucide-react'
import { useState } from 'react'
import type { FoodImage } from '@/features/foods/food-image'

const CATEGORY_ICONS: Record<FoodCategory, LucideIcon> = {
  fruit: Apple,
  vegetable: Carrot,
  grain: Wheat,
  baked: Croissant,
  dairy: Milk,
  egg: Egg,
  meat: Beef,
  poultry: Drumstick,
  seafood: Fish,
  legume_nut: Bean,
  fat: Droplet,
  sweet: Candy,
  snack: Popcorn,
  beverage: CupSoda,
  mixed_dish: CookingPot,
  herb_spice: Leaf,
  baby_food: Baby,
}

/**
 * A food's square thumbnail, one size in every state so rows never shift: the category's icon (a
 * general food icon without one) until the picture has loaded, instead of a picture, or for good
 * once the picture fails, so a broken-image icon never shows and nothing is fetched again.
 * Decorative: the row's text names the food, so the picture has no alt text.
 */
export function FoodThumbnail({ image }: { image: FoodImage }) {
  const url = image.kind === 'placeholder' ? null : image.url
  // The URL each state belongs to, so a new picture starts over instead of inheriting the state.
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const picture = url !== null && failed !== url ? url : null
  const Icon = image.category ? CATEGORY_ICONS[image.category] : Utensils

  return (
    <Center
      pos="relative"
      flex="none"
      w={{ base: 48, sm: 56 }}
      h={{ base: 48, sm: 56 }}
      bg="gray.1"
      bdrs="sm"
      c="gray.7"
    >
      {(picture === null || loaded !== picture) && <Icon size={20} strokeWidth={1.75} />}
      {picture !== null && (
        <Image
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          // A product photo comes from a third party (Open Food Facts), which needs no page address.
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(picture)}
          onError={() => setFailed(picture)}
          // A pack is drawn whole, its edges clear of the corners; a food photo fills the tile.
          fit={image.kind === 'product' ? 'contain' : 'cover'}
          p={image.kind === 'product' ? 4 : 0}
          radius="sm"
          pos="absolute"
          inset={0}
          h="100%"
          opacity={loaded === picture ? 1 : 0}
        />
      )}
    </Center>
  )
}
