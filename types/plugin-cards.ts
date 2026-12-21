import type { PLUGIN_DISPLAY_ICONS } from '@/constants/plugin-cards'

export type PluginDisplayIcon = (typeof PLUGIN_DISPLAY_ICONS)[number]

export type PluginDisplayRow = {
  icon: PluginDisplayIcon | null
  text: string
  detail: string | null
  url: string | null
}

export type PluginDisplay = {
  card: string
  rows: PluginDisplayRow[]
}

export type PublicPluginCard = {
  pluginId: string
  display: PluginDisplay
}

/** How the site owner registered a plugin: whether its card is public, which fields, and its CSS. */
export type PluginCardRegistration = {
  pluginId: string
  displayEnabled: boolean
  publicFields: string[]
  css: string
  updatedAt: string | null
}

/** A plugin seen in current or recent reports. */
export type DiscoveredPlugin = {
  pluginId: string
  fields: string[]
  cards: string[]
  lastSeenAt: string | null
  sample: PluginDisplay | null
}
