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

export type PluginCardStyleRegistration = {
  id: string
  name: string
  css: string
  deviceIds: number[]
  source?: 'plugin' | 'site'
}

/** How the site owner registered a plugin: whether its card is public, which fields, and its CSS. */
export type PluginCardRegistration = {
  pluginId: string
  priority: number
  displayEnabled: boolean
  publicFields: string[]
  css: string
  styles: PluginCardStyleRegistration[]
  updatedAt: string | null
}

/** A plugin seen in current or recent reports. */
export type DiscoveredPlugin = {
  pluginId: string
  fields: string[]
  cards: string[]
  devices: Array<{ id: number; displayName: string }>
  lastSeenAt: string | null
  sample: PluginDisplay | null
}
