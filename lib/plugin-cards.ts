import 'server-only'

import { eq } from 'drizzle-orm'

import {
  PLUGIN_CARD_CACHE_TTL_MS,
  PLUGIN_CARD_CSS_MAX_LENGTH,
  PLUGIN_CARD_PUBLIC_FIELDS_MAX,
  PLUGIN_ID_PATTERN,
} from '@/constants/plugin-cards'
import { db } from '@/lib/db'
import { pluginCards } from '@/lib/drizzle-schema'
import { readPluginDisplay, readPluginNamespace, scopePluginCardCss } from '@/lib/plugin-card-display'
import { sqlTimestamp } from '@/lib/sql-timestamp'
import type { ActivityFeedItem } from '@/types/activity'
import type { DiscoveredPlugin, PluginCardRegistration } from '@/types/plugin-cards'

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

function toRegistration(row: Row): PluginCardRegistration {
  return {
    pluginId: row.pluginId,
    displayEnabled: row.displayEnabled === true,
    publicFields: parseFields(row.publicFields),
    css: row.css ?? '',
    updatedAt: row.updatedAt ? new Date(row.updatedAt as unknown as string).toISOString() : null,
  }
}

/** Registered plugins, cached briefly: every public feed read consults them. */
export async function listPluginCards(): Promise<PluginCardRegistration[]> {
  const cached = store.wakenPluginCardsCache
  if (cached && Date.now() - cached.at < PLUGIN_CARD_CACHE_TTL_MS) return cached.registrations
  const rows = await db.select().from(pluginCards)
  store.wakenPluginCardsCache = { at: Date.now(), registrations: rows.map(toRegistration) }
  return store.wakenPluginCardsCache.registrations
}

export function isValidPluginId(pluginId: string): boolean {
  return PLUGIN_ID_PATTERN.test(pluginId)
}

/** Creates or updates a registration. `display` is never a public field: it is the card itself. */
export async function savePluginCard(input: {
  pluginId: string
  displayEnabled: boolean
  publicFields: string[]
  css: string
}): Promise<PluginCardRegistration> {
  const publicFields = [...new Set(input.publicFields.filter((field) => field !== 'display' && FIELD_PATTERN.test(field)))]
    .slice(0, PLUGIN_CARD_PUBLIC_FIELDS_MAX)
  const values = {
    displayEnabled: input.displayEnabled,
    publicFields: JSON.stringify(publicFields),
    css: input.css.slice(0, PLUGIN_CARD_CSS_MAX_LENGTH),
    updatedAt: sqlTimestamp(),
  }
  const [existing] = await db.select({ id: pluginCards.id }).from(pluginCards).where(eq(pluginCards.pluginId, input.pluginId)).limit(1)
  const [row] = existing
    ? await db.update(pluginCards).set(values).where(eq(pluginCards.id, existing.id)).returning()
    : await db.insert(pluginCards).values({ pluginId: input.pluginId, ...values }).returning()
  store.wakenPluginCardsCache = null
  return toRegistration(row!)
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
      const entry = found.get(pluginId) ?? { pluginId, fields: [], cards: [], lastSeenAt: null, sample: null }
      const display = readPluginDisplay(data.display)
      entry.fields = [...new Set([...entry.fields, ...Object.keys(data).filter((key) => key !== 'display')])].sort()
      if (display && !entry.cards.includes(display.card)) entry.cards.push(display.card)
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
    .map((registration) => scopePluginCardCss(registration.pluginId, registration.css))
    .filter((css): css is string => css !== null)
    .join('\n')
}
