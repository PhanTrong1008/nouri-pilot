# Food photos

Thumbnails for the meal form's food search, each shown for the FoodData Central records listed with
it in [`food-image.ts`](../food-image.ts) (68 records). They are illustrative: a photo shows what the
food looks like, never the user's portion or preparation, and the list says so. Every other USDA
food shows its category's icon.

An Open Food Facts product shows its own front photo instead, loaded from Open Food Facts and never
stored here. Those photos are CC BY-SA 3.0, so the list credits Open Food Facts wherever one shows.
A product without a photo shows the general food icon.

## Sources and licences

All ten here are public domain or CC0, so none requires attribution. The National Cancer Institute asks
for a courtesy credit, given here. Each licence was checked on its Wikimedia Commons file page on
2026-12-08.

| File                          | Shows                                         | Source (Wikimedia Commons)                                                                                                                   | Author                                 | Licence                                      |
| ----------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------- |
| `banana.webp`                 | A raw, ripe banana in its peel                | [Banana (1).jpg](<https://commons.wikimedia.org/wiki/File:Banana_(1).jpg>), NCI Visuals Online 2693                                          | Renee Comet, National Cancer Institute | Public domain (US government work, NIH)      |
| `apple-red.webp`              | A raw red apple                               | [Apple (1).jpg](<https://commons.wikimedia.org/wiki/File:Apple_(1).jpg>), NCI Visuals Online                                                 | Renee Comet, National Cancer Institute | Public domain (US government work, NIH)      |
| `rice-white-cooked.webp`      | A bowl of plain cooked white rice             | [A bowl of rice.jpg](https://commons.wikimedia.org/wiki/File:A_bowl_of_rice.jpg)                                                             | Douglas Perkins                        | CC0                                          |
| `rice-white-dry.webp`         | A glass bowl of dry long-grain white rice     | [Raw White Rice.jpg](https://commons.wikimedia.org/wiki/File:Raw_White_Rice.jpg)                                                             | Uthman salma                           | CC0                                          |
| `egg-boiled.webp`             | Half a peeled hard-boiled egg                 | [Overcooked hardboiled egg cut in half.jpg](https://commons.wikimedia.org/wiki/File:Overcooked_hardboiled_egg_cut_in_half.jpg)               | Ll1324                                 | CC0                                          |
| `egg-fried.webp`              | A fried egg, sunny side up, in a dark pan     | [Fried egg, sunny side up.jpg](https://commons.wikimedia.org/wiki/File:Fried_egg,_sunny_side_up.jpg)                                         | David Benbennick                       | Public domain (released by the author)       |
| `chicken-breast-raw.webp`     | Raw boneless, skinless chicken breast fillets | [Raw chicken slices.jpg](https://commons.wikimedia.org/wiki/File:Raw_chicken_slices.jpg), from Pixabay (279848)                              | kakyusei                               | CC0 (Pixabay, 2014; confirmed by a reviewer) |
| `chicken-breast-grilled.webp` | Grilled skinless chicken breasts on a plate   | [Cafe Caramel Chicken breast and French Fries.jpg](https://commons.wikimedia.org/wiki/File:Cafe_Caramel_Chicken_breast_and_French_Fries.jpg) | Yotam Nachum                           | CC0                                          |
| `oatmeal.webp`                | A bowl of cooked oatmeal with milk            | [Oatmeal (1).jpg](<https://commons.wikimedia.org/wiki/File:Oatmeal_(1).jpg>), NCI Visuals Online 2647                                        | Renee Comet, National Cancer Institute | Public domain (US government work, NIH)      |
| `broccoli-raw.webp`           | A raw broccoli stalk                          | [Good broccoli Deal!.jpg](https://commons.wikimedia.org/wiki/File:Good_broccoli_Deal!.jpg), cut from an NCI produce photo                    | Renee Comet, National Cancer Institute | Public domain (US government work, NIH)      |

## How they were made

From the Commons 960 px rendition (the fried egg's 513 × 444 original): a square crop around the
food with `sips --cropToHeightWidth` and `--cropOffset` (the banana, too long for any square, was
padded with white instead: `--padToHeightWidth 960 960 --padColor FFFFFF`), `sips -z 192 192`
(the 48 to 56 px tile at 3x or more), then `cwebp -q 82 -m 6 -metadata none`. No colour changes. Crops, in the rendition's
pixels (size, then top and left offset): apple 640 at 0, 180; cooked rice 840 at 1, 59; dry rice
580 at 311, 178; boiled egg 440 at 21, 22; fried egg 440 at 2, 42; raw chicken 600 at 40, 179;
grilled chicken 390 at 315, 150 (keeps the fries out of frame); oatmeal 640 at 0, 160; broccoli 892
at 0, 22.

Two keep a background unlike the others' light ones: the boiled egg's is a dim grey, and the fried
egg's is its dark pan. On a light background a fried egg's white loses its outline, and no public
domain or CC0 photo showed one plain egg on a light plate.

## Still an icon

Every record not listed in `food-image.ts` shows its category's icon. Among close matches, these
were left out on purpose because the photo would misstate them:

- overripe bananas, green or yellow apples (granny smith, golden delicious), peeled or cooked apples;
- glutinous, white and wild, parboiled (dry) and instant (dry) rice, and rice cooked with vegetables
  or a sauce;
- "Egg, whole, boiled or poached" (one photo cannot show both), and eggs prepared any other way;
- chicken breast with skin, or grilled with a sauce;
- oatmeal made with water (the photo shows milk), and flavored, multigrain or dry oats;
- cooked broccoli.

Foods with no photo at all are most of the catalog. A photo is added only with a source whose
licence allows it and only for the records it fairly shows.
