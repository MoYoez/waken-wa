import { NextRequest, NextResponse } from 'next/server'

import { getPublicOrigin } from '@/lib/public-request-url'
import { exchangeReporterOauthRequest } from '@/lib/reporter-oauth'
import { readJsonObject } from '@/lib/request-json'

const HTTP_STATUS = { pending: 202, denied: 403, expired: 410, exchanged: 409, invalid: 404 } as const

/** Polled by the reporter; returns its API key once, right after the request is approved. */
export async function POST(request: NextRequest) {
  const body = await readJsonObject(request)
  const result = await exchangeReporterOauthRequest(typeof body.requestCode === 'string' ? body.requestCode : '')
  if (result.status !== 'approved') {
    return NextResponse.json(
      { success: result.status === 'pending', data: { status: result.status } },
      { status: HTTP_STATUS[result.status] },
    )
  }
  return NextResponse.json({ success: true, data: { ...result, endpoint: `${getPublicOrigin(request)}/api/activity` } })
}
