import { NextRequest, NextResponse } from 'next/server'

import { requireAdminSession, unauthorizedJson } from '@/lib/admin-api-auth'
import { getRequestLanguage } from '@/lib/i18n/request-locale'
import { getT } from '@/lib/i18n/server'
import { decideReporterOauthRequest } from '@/lib/reporter-oauth'
import { readJsonObject } from '@/lib/request-json'

/** Approve or deny a reporter's connection request by its user code. */
export async function POST(request: NextRequest) {
  const session = await requireAdminSession()
  if (!session) return unauthorizedJson()
  const { t } = await getT('admin', { lng: getRequestLanguage(request) })
  const body = await readJsonObject(request)
  const decision = body.decision === 'approve' || body.decision === 'deny' ? body.decision : null
  const code = typeof body.code === 'string' ? body.code : ''
  if (!decision || !code) {
    return NextResponse.json({ success: false, error: t('api.reporterOauth.invalidDecision') }, { status: 400 })
  }
  const view = await decideReporterOauthRequest(code, decision, session.userId)
  if (!view) return NextResponse.json({ success: false, error: t('api.reporterOauth.notFound') }, { status: 404 })
  return NextResponse.json({ success: true, data: view })
}
