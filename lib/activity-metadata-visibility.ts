import {
  ACTIVITY_PUBLIC_METADATA_KEYS,
  PUBLIC_METADATA_EXTRA_KEY_MAX_LENGTH,
  PUBLIC_METADATA_EXTRA_KEYS_MAX,
} from '@/constants/activity-api'

const EXTRA_KEY_PATTERN = /^[A-Za-z0-9_.-]+$/

/** Extra public keys from the admin setting: one per line (commas also work). */
export function parsePublicMetadataKeys(raw: unknown): string[] {
  if (typeof raw !== 'string') return []
  const keys = raw
    .split(/[\n,]/)
    .map((key) => key.trim())
    .filter((key) => key.length > 0 && key.length <= PUBLIC_METADATA_EXTRA_KEY_MAX_LENGTH)
    .filter((key) => EXTRA_KEY_PATTERN.test(key))
  return [...new Set(keys)].slice(0, PUBLIC_METADATA_EXTRA_KEYS_MAX)
}

/** Stored form of the setting: one key per line, `null` when empty. */
export function normalizePublicMetadataKeys(raw: unknown): string | null {
  const keys = parsePublicMetadataKeys(raw)
  return keys.length > 0 ? keys.join('\n') : null
}

export function getPublicMetadataKeySet(extraKeysSetting: unknown): Set<string> {
  return new Set<string>([...ACTIVITY_PUBLIC_METADATA_KEYS, ...parsePublicMetadataKeys(extraKeysSetting)])
}

/** Keeps only the metadata keys visitors may see; returns `null` when nothing is left. */
export function pickPublicMetadata(
  metadata: unknown,
  allowed: Set<string>,
): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const picked = Object.fromEntries(
    Object.entries(metadata as Record<string, unknown>).filter(([key]) => allowed.has(key)),
  )
  return Object.keys(picked).length > 0 ? picked : null
}
