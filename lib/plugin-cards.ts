import 'server-only'

import { eq } from 'drizzle-orm'

import {
  PLUGIN_CARD_CACHE_TTL_MS,
  PLUGIN_CARD_CSS_MAX_LENGTH,
  PLUGIN_CARD_DEFAULT_PRIORITY,
  PLUGIN_CARD_PRIORITY_MAX,
  PLUGIN_CARD_PRIORITY_MIN,
  PLUGIN_CARD_PUBLIC_FIELDS_MAX,
  PLUGIN_CARD_STYLE_DEVICE_MAX,
  PLUGIN_CARD_STYLE_NAME_MAX_LENGTH,
  PLUGIN_CARD_STYLES_MAX,
  PLUGIN_ID_PATTERN,
} from '@/constants/plugin-cards'
import { db } from '@/lib/db'
import { pluginCards } from '@/lib/drizzle-schema'
import { readPluginDisplay, readPluginDisplayCss, readPluginNamespace, scopePluginCardCss } from '@/lib/plugin-card-display'
import { sqlTimestamp } from '@/lib/sql-timestamp'
import type { ActivityFeedItem } from '@/types/activity'
import type { DiscoveredPlugin, PluginCardRegistration, PluginCardStyleRegistration } from '@/types/plugin-cards'

type Row = typeof pluginCards.$inferSelect

// On globalThis: Next.js bundles route handlers and pages separately, and both must see a save.
const store = globalThis as typeof globalThis & {
  wakenPluginCardsCache?: { at: number; registrations: PluginCardRegistration[] } | null
}

const FIELD_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/

function parseFields(raw: unknown): string[] {
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw
  return Array.isArray(list) ? list.filter((field): field is string => typeof field === 'string') : []
}

function parseStyles(raw: unknown, legacyCss: string): PluginCardStyleRegistration[] {
  const value = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : raw
  if (!Array.isArray(value)) {
    return legacyCss ? [{ id: 'default', name: 'Default', css: legacyCss, deviceIds: [], source: 'site' }] : []
  }
  const claimedDevices = new Set<number>()
  const parsed = value
    .map((item, index): PluginCardStyleRegistration | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const style = item as Record<string, unknown>
      const css = typeof style.css === 'string' ? style.css.slice(0, PLUGIN_CARD_CSS_MAX_LENGTH) : ''
      if (!css.trim()) return null
      const deviceIds = Array.isArray(style.deviceIds)
        ? style.deviceIds
            .filter((deviceId): deviceId is number => typeof deviceId === 'number' && Number.isInteger(deviceId) && deviceId > 0)
            .slice(0, PLUGIN_CARD_STYLE_DEVICE_MAX)
            .filter((deviceId) => {
              if (claimedDevices.has(deviceId)) return false
              claimedDevices.add(deviceId)
              return true
            })
        : []
      const name = typeof style.name === 'string' && style.name.trim()
        ? style.name.trim().slice(0, PLUGIN_CARD_STYLE_NAME_MAX_LENGTH)
        : `Style ${index + 1}`
      const id = typeof style.id === 'string' && style.id.trim() ? style.id.trim() : `style-${index + 1}`
      return {
        id,
        name,
        css,
        deviceIds,
        source: style.source === 'plugin' ? 'plugin' : 'site',
      }
    })
    .filter((style): style is PluginCardStyleRegistration => style !== null)
    .slice(0, PLUGIN_CARD_STYLES_MAX)
  return parsed.length > 0 || !legacyCss
    ? parsed
    : [{ id: 'default', name: 'Default', css: legacyCss, deviceIds: [], source: 'site' }]
}

function toRegistration(row: Row): PluginCardRegistration {
  return {
    pluginId: row.pluginId,
    priority: typeof row.priority === 'number'
      ? Math.min(PLUGIN_CARD_PRIORITY_MAX, Math.max(PLUGIN_CARD_PRIORITY_MIN, row.priority))
      : PLUGIN_CARD_DEFAULT_PRIORITY,
    displayEnabled: row.displayEnabled === true,
    publicFields: parseFields(row.publicFields),
    css: row.css ?? '',
    styles: parseStyles(row.styles, row.css ?? ''),
    updatedAt: row.updatedAt ? new Date(row.updatedAt as unknown as string).toISOString() : null,
  }
}

/** Registered plugins, cached briefly: every public feed read consults them. */
export async function listPluginCards(): Promise<PluginCardRegistration[]> {
  const cached = store.wakenPluginCardsCache
  if (cached && Date.now() - cached.at < PLUGIN_CARD_CACHE_TTL_MS) return cached.registrations
  const rows = await db.select().from(pluginCards)
  store.wakenPluginCardsCache = {
    at: Date.now(),
    registrations: rows
      .map(toRegistration)
      .sort((a: PluginCardRegistration, b: PluginCardRegistration) => a.priority - b.priority || a.pluginId.localeCompare(b.pluginId)),
  }
  return store.wakenPluginCardsCache.registrations
}

export function isValidPluginId(pluginId: string): boolean {
  return PLUGIN_ID_PATTERN.test(pluginId)
}

/** Creates or updates a registration. `display` is never a public field: it is the card itself. */
export async function savePluginCard(input: {
  pluginId: string
  priority: number
  displayEnabled: boolean
  publicFields: string[]
  css: string
  styles: PluginCardStyleRegistration[]
}): Promise<PluginCardRegistration> {
  const publicFields = [...new Set(input.publicFields.filter((field) => field !== 'display' && FIELD_PATTERN.test(field)))]
    .slice(0, PLUGIN_CARD_PUBLIC_FIELDS_MAX)
  const values = {
    priority: input.priority,
    displayEnabled: input.displayEnabled,
    publicFields: JSON.stringify(publicFields),
    css: input.css.slice(0, PLUGIN_CARD_CSS_MAX_LENGTH),
    styles: JSON.stringify(
      input.styles
        .slice(0, PLUGIN_CARD_STYLES_MAX)
        .map((style, index) => ({
          id: style.id.trim() || `style-${index + 1}`,
          name: style.name.trim().slice(0, PLUGIN_CARD_STYLE_NAME_MAX_LENGTH) || `Style ${index + 1}`,
          css: style.css.slice(0, PLUGIN_CARD_CSS_MAX_LENGTH),
          deviceIds: [...new Set(style.deviceIds.filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0))]
            .slice(0, PLUGIN_CARD_STYLE_DEVICE_MAX),
          source: style.source === 'plugin' ? 'plugin' : 'site',
        })),
    ),
    updatedAt: sqlTimestamp(),
  }
  const [existing] = await db.select({ id: pluginCards.id }).from(pluginCards).where(eq(pluginCards.pluginId, input.pluginId)).limit(1)
  const [row] = existing
    ? await db.update(pluginCards).set(values).where(eq(pluginCards.id, existing.id)).returning()
    : await db.insert(pluginCards).values({ pluginId: input.pluginId, ...values }).returning()
  store.wakenPluginCardsCache = null
  return toRegistration(row!)
}

/** Stores a package-provided CSS as a shared default without enabling public display. */
export async function ensurePluginCardStylesFromMetadata(metadata: unknown): Promise<void> {
  for (const [pluginId, data] of Object.entries(readPluginNamespace(metadata))) {
    if (!readPluginDisplay(data.display)) continue
    const css = readPluginDisplayCss(data.display)
    if (!css || !scopePluginCardCss(pluginId, css)) continue

    const [existing] = await db.select().from(pluginCards).where(eq(pluginCards.pluginId, pluginId)).limit(1)
    if (!existing) {
      await db.insert(pluginCards).values({
        pluginId,
        priority: PLUGIN_CARD_DEFAULT_PRIORITY,
        displayEnabled: false,
        publicFields: JSON.stringify([]),
        css,
        styles: JSON.stringify([{ id: 'plugin-default', name: 'Plugin default', css, deviceIds: [], source: 'plugin' }]),
        updatedAt: sqlTimestamp(),
      })
      store.wakenPluginCardsCache = null
      continue
    }

    const registration = toRegistration(existing)
    if (registration.styles.some((style) => style.deviceIds.length === 0)) continue
    const styles = [
      ...registration.styles,
      { id: 'plugin-default', name: 'Plugin default', css, deviceIds: [], source: 'plugin' },
    ]
    await db
      .update(pluginCards)
      .set({ styles: JSON.stringify(styles), updatedAt: sqlTimestamp() })
      .where(eq(pluginCards.id, existing.id))
    store.wakenPluginCardsCache = null
  }
}

export async function deletePluginCard(pluginId: string): Promise<void> {
  await db.delete(pluginCards).where(eq(pluginCards.pluginId, pluginId))
  store.wakenPluginCardsCache = null
}

/** Plugins present in the given feed items, with their fields, card names and latest display. */
export function discoverPlugins(items: ActivityFeedItem[]): DiscoveredPlugin[] {
  const found = new Map<string, DiscoveredPlugin>()
  for (const item of items) {
    const seenAt = item.lastReportAt ?? item.updatedAt ?? item.startedAt ?? null
    for (const [pluginId, data] of Object.entries(readPluginNamespace(item.metadata))) {
      const entry = found.get(pluginId) ?? {
        pluginId,
        fields: [],
        cards: [],
        devices: [],
        lastSeenAt: null,
        sample: null,
      }
      const display = readPluginDisplay(data.display)
      entry.fields = [...new Set([...entry.fields, ...Object.keys(data).filter((key) => key !== 'display')])].sort()
      if (display && !entry.cards.includes(display.card)) entry.cards.push(display.card)
      if (item.deviceId != null && !entry.devices.some((device) => device.id === item.deviceId)) {
        entry.devices.push({ id: item.deviceId, displayName: item.device })
        entry.devices.sort((a, b) => a.displayName.localeCompare(b.displayName))
      }
      if (!entry.lastSeenAt || (seenAt && seenAt > entry.lastSeenAt)) {
        entry.lastSeenAt = seenAt
        entry.sample = display ?? entry.sample
      }
      found.set(pluginId, entry)
    }
  }
  return [...found.values()].sort((a, b) => a.pluginId.localeCompare(b.pluginId))
}

/** What visitors may see of metadata.plugins: registered plugins only, their card and chosen fields. */
export function pickPublicPluginMetadata(
  metadata: unknown,
  registrations: PluginCardRegistration[],
): Record<string, Record<string, unknown>> | null {
  const plugins = readPluginNamespace(metadata)
  const visible: Record<string, Record<string, unknown>> = {}
  for (const registration of registrations) {
    const data = plugins[registration.pluginId]
    if (!data) continue
    const picked: Record<string, unknown> = Object.fromEntries(
      registration.publicFields.filter((field) => field in data).map((field) => [field, data[field]]),
    )
    const display = registration.displayEnabled ? readPluginDisplay(data.display) : null
    if (display) picked.display = display
    if (Object.keys(picked).length > 0) visible[registration.pluginId] = picked
  }
  return Object.keys(visible).length > 0 ? visible : null
}

/** The CSS of every public card, each scoped to its own card. */
export function buildPluginCardCss(registrations: PluginCardRegistration[]): string {
  return registrations
    .filter((registration) => registration.displayEnabled)
    .flatMap((registration) => {
      const styles = registration.styles.length
        ? registration.styles
        : registration.css
          ? [{ id: 'default', name: 'Default', css: registration.css, deviceIds: [], source: 'site' }]
          : []
      return [...styles].sort((a, b) => Number(a.source === 'plugin') - Number(b.source === 'plugin')).flatMap((style) => {
        if (style.deviceIds.length === 0) return [scopePluginCardCss(registration.pluginId, style.css)]
        return style.deviceIds.map((deviceId) => scopePluginCardCss(registration.pluginId, style.css, deviceId))
      })
    })
    .filter((css): css is string => css !== null)
    .join('\n')
}
