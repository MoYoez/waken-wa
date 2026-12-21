import 'server-only'

import { randomBytes, randomInt } from 'node:crypto'

import { and, eq, isNotNull, isNull, lt } from 'drizzle-orm'

import {
  REPORTER_OAUTH_REQUEST_TTL_MS,
  REPORTER_OAUTH_USER_CODE_ALPHABET,
  REPORTER_OAUTH_USER_CODE_LENGTH,
} from '@/constants/reporter-oauth'
import { clearActivityFeedDataCache } from '@/lib/activity-feed'
import { clearApiTokenAuthCache, storedFormFromPlainSecret } from '@/lib/api-token-secret'
import { db } from '@/lib/db'
import { clearDeviceAuthCache } from '@/lib/device-auth-cache'
import { apiTokens, devices, reporterOauthRequests } from '@/lib/drizzle-schema'
import { sqlDate, sqlTimestamp } from '@/lib/sql-timestamp'
import type {
  ReporterOauthDeviceType,
  ReporterOauthExchangeResult,
  ReporterOauthRequestInput,
  ReporterOauthRequestState,
  ReporterOauthRequestView,
} from '@/types/reporter-oauth'

type RequestRow = typeof reporterOauthRequests.$inferSelect

/** "ABCD2345" -> "ABCD-2345" for display. */
export function formatReporterOauthUserCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

/** Accepts the code with or without the dash, in any case. */
export function normalizeReporterOauthUserCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function createUserCode(): string {
  return Array.from({ length: REPORTER_OAUTH_USER_CODE_LENGTH }, () =>
    REPORTER_OAUTH_USER_CODE_ALPHABET[randomInt(REPORTER_OAUTH_USER_CODE_ALPHABET.length)],
  ).join('')
}

function stateOf(row: RequestRow): ReporterOauthRequestState {
  if (row.exchangedAt) return 'exchanged'
  if (row.deniedAt) return 'denied'
  if (new Date(row.expiresAt as unknown as string).getTime() <= Date.now()) return 'expired'
  return row.approvedAt ? 'approved' : 'pending'
}

function viewOf(row: RequestRow): ReporterOauthRequestView {
  return {
    userCode: formatReporterOauthUserCode(row.userCode),
    deviceName: row.deviceName,
    deviceType: row.deviceType as ReporterOauthDeviceType | null,
    generatedHashKey: row.generatedHashKey,
    clientName: row.clientName,
    expiresAt: new Date(row.expiresAt as unknown as string).toISOString(),
    state: stateOf(row),
  }
}

async function findByUserCode(userCodeRaw: string): Promise<RequestRow | null> {
  const userCode = normalizeReporterOauthUserCode(userCodeRaw)
  if (!userCode) return null
  const [row] = await db.select().from(reporterOauthRequests).where(eq(reporterOauthRequests.userCode, userCode)).limit(1)
  return row ?? null
}

/** Starts a request. Expired, unused requests are cleared on the way. */
export async function createReporterOauthRequest(input: ReporterOauthRequestInput) {
  await db
    .delete(reporterOauthRequests)
    .where(and(lt(reporterOauthRequests.expiresAt, sqlTimestamp() as any), isNull(reporterOauthRequests.exchangedAt)))
  const requestCode = randomBytes(32).toString('hex')
  const userCode = createUserCode()
  const expiresAt = new Date(Date.now() + REPORTER_OAUTH_REQUEST_TTL_MS)
  await db.insert(reporterOauthRequests).values({
    requestCode,
    userCode,
    deviceName: input.deviceName,
    deviceType: input.deviceType,
    generatedHashKey: input.generatedHashKey,
    clientName: input.clientName,
    expiresAt: sqlDate(expiresAt) as any,
  } as any)
  return { requestCode, userCode: formatReporterOauthUserCode(userCode), expiresAt }
}

export async function getReporterOauthRequestView(userCode: string): Promise<ReporterOauthRequestView | null> {
  const row = await findByUserCode(userCode)
  return row ? viewOf(row) : null
}

/** Approves or denies a pending request; returns the request as it is afterwards. */
export async function decideReporterOauthRequest(
  userCode: string,
  decision: 'approve' | 'deny',
  adminUserId: number,
): Promise<ReporterOauthRequestView | null> {
  const row = await findByUserCode(userCode)
  if (!row) return null
  if (stateOf(row) !== 'pending') return viewOf(row)
  const now = sqlTimestamp() as any
  const [updated] = await db
    .update(reporterOauthRequests)
    .set(decision === 'approve' ? { approvedAt: now, approvedBy: adminUserId } : { deniedAt: now })
    .where(and(eq(reporterOauthRequests.id, row.id), isNull(reporterOauthRequests.approvedAt), isNull(reporterOauthRequests.deniedAt)))
    .returning()
  return viewOf(updated ?? row)
}

/**
 * The reporter polls with its secret request code. Once approved, the first call creates a
 * dedicated API token and binds the reporter's device to it (creating the device when new).
 */
export async function exchangeReporterOauthRequest(requestCodeRaw: string): Promise<ReporterOauthExchangeResult> {
  const requestCode = requestCodeRaw.trim().toLowerCase()
  const [row] = requestCode
    ? await db.select().from(reporterOauthRequests).where(eq(reporterOauthRequests.requestCode, requestCode)).limit(1)
    : []
  if (!row) return { status: 'invalid' }
  const state = stateOf(row)
  if (state !== 'approved') return { status: state }

  const [claimed] = await db
    .update(reporterOauthRequests)
    .set({ exchangedAt: sqlTimestamp() as any })
    .where(and(eq(reporterOauthRequests.id, row.id), isNull(reporterOauthRequests.exchangedAt), isNotNull(reporterOauthRequests.approvedAt)))
    .returning({ id: reporterOauthRequests.id })
  if (!claimed) return { status: 'exchanged' }

  const apiKey = randomBytes(32).toString('hex')
  const [token] = await db
    .insert(apiTokens)
    .values({ name: `${row.deviceName} (Reporter)`, token: storedFormFromPlainSecret(apiKey), isActive: true })
    .returning({ id: apiTokens.id })

  const now = sqlTimestamp()
  const [existing] = await db.select({ id: devices.id }).from(devices).where(eq(devices.generatedHashKey, row.generatedHashKey)).limit(1)
  const [device] = existing
    ? await db
      .update(devices)
      .set({ apiTokenId: token!.id, status: 'active', updatedAt: now })
      .where(eq(devices.id, existing.id))
      .returning({ id: devices.id, displayName: devices.displayName })
    : await db
      .insert(devices)
      .values({ displayName: row.deviceName, generatedHashKey: row.generatedHashKey, status: 'active', apiTokenId: token!.id, updatedAt: now })
      .returning({ id: devices.id, displayName: devices.displayName })

  await db.update(reporterOauthRequests).set({ deviceId: device!.id }).where(eq(reporterOauthRequests.id, row.id))
  clearApiTokenAuthCache()
  clearDeviceAuthCache()
  await clearActivityFeedDataCache()
  return { status: 'approved', apiKey, deviceId: device!.id, deviceName: device!.displayName, generatedHashKey: row.generatedHashKey }
}
