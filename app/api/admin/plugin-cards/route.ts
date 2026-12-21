import { NextRequest, NextResponse } from 'next/server'

import { getActivityFeedData } from '@/lib/activity-feed'
import { requireAdminSession, unauthorizedJson } from '@/lib/admin-api-auth'
import { getRequestLanguage } from '@/lib/i18n/request-locale'
import { getT } from '@/lib/i18n/server'
import { deletePluginCard, discoverPlugins, isValidPluginId, listPluginCards, savePluginCard } from '@/lib/plugin-cards'
import { readJsonObject } from '@/lib/request-json'

/** Plugins seen in current and recent reports, and how each is registered. */
export async function GET() {
  if (!(await requireAdminSession())) return unauthorizedJson()
  const feed = await getActivityFeedData()
  return NextResponse.json({
    success: true,
    data: {
      discovered: discoverPlugins([...feed.activeStatuses, ...feed.recentActivities]),
      registrations: await listPluginCards(),
    },
  })
}

export async function PUT(request: NextRequest) {
  if (!(await requireAdminSession())) return unauthorizedJson()
  const { t } = await getT('admin', { lng: getRequestLanguage(request) })
  const body = await readJsonObject(request)
  const pluginId = typeof body.pluginId === 'string' ? body.pluginId : ''
  if (!isValidPluginId(pluginId)) {
    return NextResponse.json({ success: false, error: t('api.pluginCards.invalidPluginId') }, { status: 400 })
  }
  const data = await savePluginCard({
    pluginId,
    displayEnabled: body.displayEnabled === true,
    publicFields: Array.isArray(body.publicFields) ? body.publicFields.filter((field): field is string => typeof field === 'string') : [],
    css: typeof body.css === 'string' ? body.css : '',
  })
  return NextResponse.json({ success: true, data })
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdminSession())) return unauthorizedJson()
  await deletePluginCard(request.nextUrl.searchParams.get('pluginId') ?? '')
  return NextResponse.json({ success: true })
}
