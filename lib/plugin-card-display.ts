import {
  PLUGIN_CARD_CSS_MAX_LENGTH,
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

/** Reads a package-provided default CSS without making it part of the display row type. */
export function readPluginDisplayCss(raw: unknown): string | null {
  const display = asRecord(raw)
  if (!display || typeof display.css !== 'string') return null
  const css = display.css.trim().slice(0, PLUGIN_CARD_CSS_MAX_LENGTH)
  return css || null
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

/** Cards to render from already-public metadata, preserving the server's priority order. */
export function readPublicPluginCards(metadata: unknown): PublicPluginCard[] {
  return Object.entries(readPluginNamespace(metadata))
    .map(([pluginId, data]) => ({ pluginId, display: readPluginDisplay(data.display) }))
    .filter((card): card is PublicPluginCard => card.display !== null)
}

function findClosingBrace(css: string, openingBrace: number): number {
  let depth = 1
  let quote: '"' | "'" | null = null
  for (let index = openingBrace + 1; index < css.length; index += 1) {
    const char = css[index]
    if (quote) {
      if (char === quote && css[index - 1] !== '\\') quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '{') depth += 1
    if (char === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

/** Pulls top-level `:host { ... }` rules out so they can style the whole device card. */
function splitHostCss(pluginId: string, css: string, deviceId?: number): { cardCss: string; hostCss: string } {
  const deviceSelector = deviceId == null ? '' : `[data-plugin-device="${deviceId}"]`
  const hostSelector = `[data-plugin-card-host~="${pluginId}"]${deviceSelector}`
  let cardCss = css
  let hostCss = ''

  while (true) {
    const position = cardCss.indexOf(':host')
    if (position < 0) break
    const before = cardCss.slice(0, position)
    const boundary = Math.max(before.lastIndexOf('}'), before.lastIndexOf(';'))
    const ruleStart = boundary + 1
    const openingBrace = cardCss.indexOf('{', position)
    if (openingBrace < 0) break
    const prelude = cardCss.slice(ruleStart, openingBrace).trim()
    const selectors = prelude.split(',').map((selector) => selector.trim()).filter(Boolean)
    if (selectors.length === 0 || selectors.some((selector) => !selector.startsWith(':host'))) break
    const closingBrace = findClosingBrace(cardCss, openingBrace)
    if (closingBrace < 0) break
    const scopedPrelude = selectors
      .map((selector) => selector.replace(/:host\b/g, hostSelector))
      .join(', ')
    hostCss += `${scopedPrelude}{${cardCss.slice(openingBrace + 1, closingBrace)}}\n`
    cardCss = `${cardCss.slice(0, ruleStart)}${cardCss.slice(closingBrace + 1)}`
  }

  return { cardCss, hostCss }
}

/**
 * A card's CSS nested under its own selector, so it only styles that card. Returns `null` when the
 * braces do not balance (the CSS could otherwise close the nesting and reach the rest of the page).
 */
export function scopePluginCardCss(pluginId: string, css: string, deviceId?: number): string | null {
  if (!css.trim()) return null
  let depth = 0
  for (const char of css) {
    if (char === '{') depth += 1
    if (char === '}') depth -= 1
    if (depth < 0) return null
  }
  if (depth !== 0) return null
  const { cardCss, hostCss } = splitHostCss(pluginId, css, deviceId)
  const deviceSelector = deviceId == null ? '' : `[data-plugin-device="${deviceId}"]`
  return `${hostCss.replace(/</g, '')}[data-plugin-card="${pluginId}"]${deviceSelector}{${cardCss.replace(/</g, '')}}`
}
