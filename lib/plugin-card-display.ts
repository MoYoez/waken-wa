import {
  PLUGIN_CARD_DEFAULT_NAME,
  PLUGIN_CARD_NAME_PATTERN,
  PLUGIN_DISPLAY_DETAIL_MAX_LENGTH,
  PLUGIN_DISPLAY_ICONS,
  PLUGIN_DISPLAY_MAX_ROWS,
  PLUGIN_DISPLAY_TEXT_MAX_LENGTH,
  PLUGIN_ID_PATTERN,
  PLUGIN_METADATA_NAMESPACE,
} from '@/constants/plugin-cards'
import type { PluginDisplay, PluginDisplayIcon, PluginDisplayRow, PublicPluginCard } from '@/types/plugin-cards'

const ICONS = new Set<string>(PLUGIN_DISPLAY_ICONS)

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null

const shortText = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  const text = value.replace(/\s+/g, ' ').trim()
  return text ? Array.from(text).slice(0, max).join('') : null
}

const httpsUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Reads a plugin's `display` into plain text rows: at most 3, length-capped, whitelisted icons, https links. */
export function readPluginDisplay(raw: unknown): PluginDisplay | null {
  const display = asRecord(raw)
  if (!display || !Array.isArray(display.rows)) return null
  const rows = display.rows
    .map((row): PluginDisplayRow | null => {
      const item = asRecord(row)
      const text = item ? shortText(item.text, PLUGIN_DISPLAY_TEXT_MAX_LENGTH) : null
      if (!item || !text) return null
      return {
        icon: typeof item.icon === 'string' && ICONS.has(item.icon) ? (item.icon as PluginDisplayIcon) : null,
        text,
        detail: shortText(item.detail, PLUGIN_DISPLAY_DETAIL_MAX_LENGTH),
        url: httpsUrl(item.url),
      }
    })
    .filter((row): row is PluginDisplayRow => row !== null)
    .slice(0, PLUGIN_DISPLAY_MAX_ROWS)
  if (rows.length === 0) return null
  const card = typeof display.card === 'string' && PLUGIN_CARD_NAME_PATTERN.test(display.card)
    ? display.card
    : PLUGIN_CARD_DEFAULT_NAME
  return { card, rows }
}

/** The plugin namespace of a metadata object, keeping only valid plugin ids. */
export function readPluginNamespace(metadata: unknown): Record<string, Record<string, unknown>> {
  const plugins = asRecord(asRecord(metadata)?.[PLUGIN_METADATA_NAMESPACE])
  if (!plugins) return {}
  return Object.fromEntries(
    Object.entries(plugins)
      .filter(([id]) => PLUGIN_ID_PATTERN.test(id))
      .map(([id, value]) => [id, asRecord(value)])
      .filter((entry): entry is [string, Record<string, unknown>] => entry[1] !== null),
  )
}

/** Cards to render from already-public metadata, in plugin id order. */
export function readPublicPluginCards(metadata: unknown): PublicPluginCard[] {
  return Object.entries(readPluginNamespace(metadata))
    .map(([pluginId, data]) => ({ pluginId, display: readPluginDisplay(data.display) }))
    .filter((card): card is PublicPluginCard => card.display !== null)
    .sort((a, b) => a.pluginId.localeCompare(b.pluginId))
}

/**
 * A card's CSS nested under its own selector, so it only styles that card. Returns `null` when the
 * braces do not balance (the CSS could otherwise close the nesting and reach the rest of the page).
 */
export function scopePluginCardCss(pluginId: string, css: string): string | null {
  if (!css.trim()) return null
  let depth = 0
  for (const char of css) {
    if (char === '{') depth += 1
    if (char === '}') depth -= 1
    if (depth < 0) return null
  }
  return depth === 0 ? `[data-plugin-card="${pluginId}"]{${css.replace(/</g, '')}}` : null
}
