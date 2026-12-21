import { NextRequest, NextResponse } from 'next/server'

import { GENERATED_HASH_KEY_MAX_LENGTH, GENERATED_HASH_KEY_MIN_LENGTH } from '@/constants/device'
import {
  REPORTER_OAUTH_AUTHORIZE_PATH,
  REPORTER_OAUTH_DEVICE_TYPES,
  REPORTER_OAUTH_NAME_MAX_LENGTH,
  REPORTER_OAUTH_POLL_INTERVAL_SEC,
} from '@/constants/reporter-oauth'
import { getRequestLanguage } from '@/lib/i18n/request-locale'
import { getT } from '@/lib/i18n/server'
import { getPublicOrigin } from '@/lib/public-request-url'
import { createReporterOauthRequest } from '@/lib/reporter-oauth'
import { readJsonObject } from '@/lib/request-json'

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** A reporter asks to be connected; an admin approves it at the returned URL. */
export async function POST(request: NextRequest) {
  const { t } = await getT('admin', { lng: getRequestLanguage(request) })
  const body = await readJsonObject(request)
  const deviceName = text(body.deviceName)
  const generatedHashKey = text(body.generatedHashKey)
  if (!deviceName || deviceName.length > REPORTER_OAUTH_NAME_MAX_LENGTH) {
    return NextResponse.json({ success: false, error: t('api.reporterOauth.invalidDeviceName') }, { status: 400 })
  }
  if (generatedHashKey.length < GENERATED_HASH_KEY_MIN_LENGTH || generatedHashKey.length > GENERATED_HASH_KEY_MAX_LENGTH) {
    return NextResponse.json({ success: false, error: t('api.reporterOauth.invalidDeviceKey') }, { status: 400 })
  }
  const created = await createReporterOauthRequest({
    deviceName,
    generatedHashKey,
    deviceType: REPORTER_OAUTH_DEVICE_TYPES.find((type) => type === text(body.deviceType)) ?? null,
    clientName: text(body.clientName).slice(0, REPORTER_OAUTH_NAME_MAX_LENGTH) || null,
  })
  const authorizeUrl = `${getPublicOrigin(request)}${REPORTER_OAUTH_AUTHORIZE_PATH}?code=${encodeURIComponent(created.userCode)}`
  return NextResponse.json(
    {
      success: true,
      data: {
        requestCode: created.requestCode,
        userCode: created.userCode,
        authorizeUrl,
        expiresAt: created.expiresAt.toISOString(),
        interval: REPORTER_OAUTH_POLL_INTERVAL_SEC,
      },
    },
    { status: 201 },
  )
}
