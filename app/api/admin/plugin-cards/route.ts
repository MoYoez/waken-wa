import { NextRequest, NextResponse } from 'next/server'

import {
  PLUGIN_CARD_DEFAULT_PRIORITY,
  PLUGIN_CARD_PRIORITY_MAX,
  PLUGIN_CARD_PRIORITY_MIN,
} from '@/constants/plugin-cards'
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
  const priority = body.priority === undefined ? PLUGIN_CARD_DEFAULT_PRIORITY : body.priority
  if (
    typeof priority !== 'number' ||
    !Number.isInteger(priority) ||
    priority < PLUGIN_CARD_PRIORITY_MIN ||
    priority > PLUGIN_CARD_PRIORITY_MAX
  ) {
    return NextResponse.json({ success: false, error: t('api.pluginCards.invalidPriority') }, { status: 400 })
  }
  const data = await savePluginCard({
    pluginId,
    priority,
    displayEnabled: body.displayEnabled === true,
    publicFields: Array.isArray(body.publicFields) ? body.publicFields.filter((field): field is string => typeof field === 'string') : [],
    css: typeof body.css === 'string' ? body.css : '',
    styles: Array.isArray(body.styles)
      ? body.styles.filter((style): style is { id: string; name: string; css: string; deviceIds: number[]; source?: 'plugin' | 'site' } => (
          Boolean(style) &&
          typeof style === 'object' &&
          !Array.isArray(style) &&
          typeof style.id === 'string' &&
          typeof style.name === 'string' &&
          typeof style.css === 'string' &&
          Array.isArray(style.deviceIds) &&
          style.deviceIds.every((deviceId: unknown) => typeof deviceId === 'number') &&
          (style.source === undefined || style.source === 'plugin' || style.source === 'site')
        ))
      : [],
  })
  return NextResponse.json({ success: true, data })
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdminSession())) return unauthorizedJson()
  await deletePluginCard(request.nextUrl.searchParams.get('pluginId') ?? '')
  return NextResponse.json({ success: true })
}
