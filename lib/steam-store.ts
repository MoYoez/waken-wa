import 'server-only'

const STORE_TTL_MS = 24 * 60 * 60 * 1000
const RETRY_MS = 5 * 60 * 1000
const MAX_ENTRIES = 128

type StoreDetails = { name: string; header?: string; capsule?: string }
type CacheEntry = { expiresAt: number; details: StoreDetails | null }

const cache = new Map<string, CacheEntry>()
const pending = new Map<string, Promise<StoreDetails | null>>()

function SteamImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.steamstatic.com')) return
  return url.href
}

async function LoadStoreDetails(appId: string): Promise<StoreDetails | null> {
  try {
    const url = new URL('https://store.steampowered.com/api/appdetails')
    url.search = new URLSearchParams({ appids: appId, l: 'schinese', cc: 'hk' }).toString()
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
    if (!response.ok) return null
    const entry = (await response.json())?.[appId]
    if (!entry?.success || !entry.data) return null
    const { name, header_image, capsule_image } = entry.data
    return {
      name: typeof name === 'string' ? name.trim() : '',
      header: SteamImage(header_image),
      capsule: SteamImage(capsule_image),
    }
  } catch {
    return null
  }
}

export async function GetSteamStoreDetails(appId: string): Promise<StoreDetails | null> {
  if (!/^[1-9]\d{0,9}$/.test(appId)) return null
  const cached = cache.get(appId)
  if (cached && cached.expiresAt > Date.now()) return cached.details
  const inflight = pending.get(appId)
  if (inflight) return inflight

  const request = LoadStoreDetails(appId).then((result) => {
    const details = result ?? cached?.details ?? null
    const ttl = result?.name && (result.header || result.capsule) ? STORE_TTL_MS : RETRY_MS
    cache.delete(appId)
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!)
    cache.set(appId, { details, expiresAt: Date.now() + ttl })
    return details
  }).finally(() => pending.delete(appId))
  pending.set(appId, request)
  return request
}
