import { createTheme } from '@mantine/core'

/**
 * Mantine's default theme with teal as the primary colour, plus two keys kept for accessibility:
 * - primaryShade 9: white text on the default filled shade (6) measures 2.5:1 for teal and 3.3:1
 *   for red, under WCAG AA's 4.5:1; shade 9 gives 5.0:1 and 5.5:1.
 * - respectReducedMotion: by default Mantine animates even when the system asks for reduced motion.
 *   The e2e suite runs with that preference too (playwright.config.ts).
 */
export const theme = createTheme({
  primaryColor: 'teal',
  primaryShade: 9,
  respectReducedMotion: true,
})
