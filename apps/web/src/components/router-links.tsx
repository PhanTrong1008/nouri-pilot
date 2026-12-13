import {
  ActionIcon,
  type ActionIconProps,
  Anchor,
  type AnchorProps,
  Button,
  type ButtonProps,
  NavLink,
  type NavLinkProps,
} from '@mantine/core'
import { createLink } from '@tanstack/react-router'
import type { ComponentPropsWithRef } from 'react'

// Mantine's link-like components as router links. `component={Link}` renders the same <a>, but types
// `to` and `search` for any route, so a wrong search param would slip through; createLink keeps the
// router's own typing (TanStack Router's documented way to wrap a component library).
type AnchorElementProps = Omit<ComponentPropsWithRef<'a'>, 'color' | 'style'>

export const NavLinkLink = createLink((props: NavLinkProps & AnchorElementProps) => (
  <NavLink component="a" {...props} />
))

export const ButtonLink = createLink((props: ButtonProps & AnchorElementProps) => (
  <Button component="a" {...props} />
))

export const ActionIconLink = createLink((props: ActionIconProps & AnchorElementProps) => (
  <ActionIcon component="a" {...props} />
))

export const AnchorLink = createLink((props: AnchorProps & AnchorElementProps) => (
  <Anchor component="a" {...props} />
))
