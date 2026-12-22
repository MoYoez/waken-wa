import 'server-only'

import { readPublicPluginCards } from '@/lib/plugin-card-display'
import {
  getDisplayDeviceIcon,
  getDisplayStatusIcon,
  getInitials,
  getSectionTitle,
  resolveStatusCardRenderLines,
} from '@/lib/status-card-render-shared'
import { iconElement, textElement } from '@/lib/status-card-svg-elements'
import { escapeAttr, escapeXml, truncateText, truncateTextByUnits } from '@/lib/status-card-text'
import type { PluginDisplayIcon } from '@/types/plugin-cards'
import type { StatusCardCoverRenderParams, StatusCardIcon } from '@/types/status-card'

function ResolvePluginStatusIcon(icon: PluginDisplayIcon | null): StatusCardIcon {
  switch (icon) {
    case 'code':
      return 'code'
    case 'gamepad-2':
      return 'gamepad'
    case 'music':
      return 'music'
    case 'phone':
    case 'smartphone':
      return 'mobile'
    case 'laptop':
    case 'monitor':
      return 'desktop'
    default:
      return 'app'
  }
}

function ResolvePluginStatus(activity: StatusCardCoverRenderParams['activity']): { text: string; icon: StatusCardIcon } | null {
  if (!activity) return null
  const row = readPublicPluginCards(activity.metadata).flatMap((card) => card.display.rows)[0]
  return row ? { text: row.text, icon: ResolvePluginStatusIcon(row.icon) } : null
}

/** A spacious cover card with a clear hero, one current status, and one media row. */
export function renderCoverV2StatusCardSvg({
  options,
  profile,
  activity,
  avatarDataUri,
  coverDataUri,
  inClassStatusActive = false,
  inClassOccurrence,
  state,
}: StatusCardCoverRenderParams): string {
  const width = options.width
  const padding = Math.max(24, Math.min(64, Math.round(width * 0.04)))
  const innerWidth = width - padding * 2
  const heroHeight = Math.max(180, Math.min(520, Math.round(width * 0.39)))
  const avatarSize = options.showHeader && options.showAvatar
    ? Math.min(180, Math.max(64, Math.round(width * 0.13)))
    : 0
  const avatarX = padding + 4
  const avatarY = avatarSize > 0 ? Math.round(heroHeight * 0.4) : 0
  const {
    steamLine,
    statusLine,
    deviceLine,
    mediaLine,
    shouldPrioritizeGame,
    shouldUseInClassStatus,
  } = resolveStatusCardRenderLines({
    options,
    activity,
    state,
    inClassStatusActive,
    inClassOccurrence,
  })
  const pluginStatus = state === 'active' ? ResolvePluginStatus(activity) : null
  const statusIcon = getDisplayStatusIcon({
    state,
    activity,
    statusLine,
    shouldPrioritizeGame,
    shouldUseInClassStatus,
    inactiveFallback: 'hourglass',
  }) ?? 'hourglass'
  const sectionTitle = getSectionTitle(state, profile.currentlyText || '当前状态')
  const statusText = pluginStatus?.text || statusLine || sectionTitle
  const displayStatusIcon = pluginStatus?.icon ?? statusIcon
  const mediaText = mediaLine || '暂无播放'
  const statusBoxSize = Math.max(64, Math.min(112, Math.round(width * 0.072)))
  const statusIconSize = Math.max(18, Math.min(48, Math.round(width * 0.032)))
  const mediaIconSize = Math.max(18, Math.min(32, Math.round(width * 0.02)))
  const bodyTop = Math.round(width * 0.33) + (avatarSize > 0 ? 6 : 24)
  const statusRowY = bodyTop + 56
  const statusRowHeight = statusBoxSize
  const mediaY = statusRowY + statusRowHeight + 24
  const height = Math.max(options.height, mediaY + padding + 20)
  const headerX = avatarSize > 0
    ? avatarX + avatarSize + Math.max(24, Math.round(width * 0.026))
    : padding
  const headerY = avatarSize > 0
    ? avatarY + Math.round(avatarSize * 0.4)
    : heroHeight - 31
  const headerMaxUnits = Math.max(80, Math.floor((width - headerX - padding) * 1.1))
  const statusX = padding + statusBoxSize + Math.max(24, Math.round(width * 0.025))
  const statusUnits = Math.max(24, Math.floor((width - statusX - padding) / 8.8))
  const mediaX = Math.max(padding, Math.round(width / 2 - Math.max(72, width * 0.06)))
  const mediaUnits = Math.max(24, Math.floor((width - mediaX - padding) / 7.4))
  const defs = [
    '<linearGradient id="coverV2Fallback" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="' + options.accent + '" stop-opacity="0.82"/>',
    '<stop offset="100%" stop-color="' + options.muted + '" stop-opacity="0.74"/>',
    '</linearGradient>',
    '<linearGradient id="coverV2Shade" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0%" stop-color="#0F172A" stop-opacity="0.04"/>',
    '<stop offset="68%" stop-color="#0F172A" stop-opacity="0.18"/>',
    '<stop offset="100%" stop-color="' + options.bg + '" stop-opacity="1"/>',
    '</linearGradient>',
    '<filter id="coverV2AvatarShadow" x="-28%" y="-28%" width="156%" height="156%">',
    '<feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#0F172A" flood-opacity="0.22"/>',
    '</filter>',
    '<clipPath id="coverV2AvatarClip"><circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + avatarSize / 2 + '"/></clipPath>',
    '<clipPath id="coverV2CardClip"><rect x="0" y="0" width="' + width + '" height="' + height + '" rx="' + options.radius + '"/></clipPath>',
  ]
  const nodes: string[] = [
    '<g clip-path="url(#coverV2CardClip)">',
    coverDataUri
      ? '<image href="' + escapeAttr(coverDataUri) + '" x="0" y="0" width="' + width + '" height="' + heroHeight + '" preserveAspectRatio="xMidYMid slice"/>'
      : '<rect x="0" y="0" width="' + width + '" height="' + heroHeight + '" fill="url(#coverV2Fallback)"/>',
    '<rect x="0" y="0" width="' + width + '" height="' + heroHeight + '" fill="url(#coverV2Shade)"/>',
    '</g>',
  ]

  if (avatarSize > 0) {
    nodes.push(
      '<circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + (avatarSize / 2 + 5) + '" fill="' + options.bg + '" filter="url(#coverV2AvatarShadow)"/>',
    )
    if (avatarDataUri) {
      nodes.push(
        '<image href="' + escapeAttr(avatarDataUri) + '" x="' + avatarX + '" y="' + avatarY + '" width="' + avatarSize + '" height="' + avatarSize + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#coverV2AvatarClip)"/>',
      )
    } else {
      nodes.push(
        '<circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + avatarSize / 2 + '" fill="' + options.accent + '" opacity="0.16"/>',
        '<text x="' + (avatarX + avatarSize / 2) + '" y="' + (avatarY + 42) + '" fill="' + options.accent + '" class="coverV2AvatarInitials" text-anchor="middle">' + escapeXml(getInitials(profile.name)) + '</text>',
      )
    }
    nodes.push(
      '<circle cx="' + (avatarX + avatarSize - 8) + '" cy="' + (avatarY + avatarSize - 9) + '" r="8" fill="' + (state === 'active' ? options.accent : options.muted) + '" stroke="' + options.bg + '" stroke-width="4"/>',
    )
  }

  if (options.showHeader) {
    if (options.showName) {
      nodes.push(textElement({
        x: headerX,
        y: headerY,
        fill: '#FFFFFF',
        className: 'coverV2Name',
        text: truncateTextByUnits(profile.name || 'Waken', headerMaxUnits),
      }))
    }
    if (options.showBio && profile.bio) {
      nodes.push(textElement({
        x: headerX,
        y: headerY + 24,
        fill: '#FFFFFF',
        className: 'coverV2Bio',
        text: truncateTextByUnits(profile.bio, headerMaxUnits),
      }))
    }
  }

  nodes.push(
    '<rect x="' + padding + '" y="' + (bodyTop + 4) + '" width="6" height="32" rx="3" fill="' + options.accent + '"/>',
    textElement({
      x: padding + 22,
      y: bodyTop + 28,
      fill: options.muted,
      className: 'coverV2Kicker',
      text: truncateText(sectionTitle, Math.max(12, Math.floor(innerWidth / 8))),
    }),
    '<rect x="' + padding + '" y="' + statusRowY + '" width="' + statusBoxSize + '" height="' + statusBoxSize + '" rx="' + Math.round(statusBoxSize * 0.3) + '" fill="' + options.accent + '" opacity="0.11"/>',
    iconElement({
      type: displayStatusIcon,
      x: padding + Math.round((statusBoxSize - statusIconSize) / 2),
      y: statusRowY + Math.round((statusBoxSize - statusIconSize) / 2),
      size: statusIconSize,
      stroke: options.accent,
      opacity: 0.78,
    }),
    textElement({
      x: statusX,
      y: statusRowY + Math.round(statusBoxSize * 0.56),
      fill: options.fg,
      className: 'coverV2Status',
      text: truncateTextByUnits(statusText, statusUnits),
    }),
  )
  if (deviceLine) {
    nodes.push(textElement({
      x: statusX,
      y: statusRowY + Math.round(statusBoxSize * 0.86),
      fill: options.muted,
      className: 'coverV2Device',
      text: truncateTextByUnits(deviceLine, Math.max(24, Math.floor((innerWidth - 88) / 7.4))),
    }))
  }

  nodes.push(
    '<line x1="' + padding + '" y1="' + (mediaY - 16) + '" x2="' + (width - padding) + '" y2="' + (mediaY - 16) + '" stroke="' + options.border + '" stroke-width="1" opacity="0.54"/>',
    iconElement({ type: 'music', x: mediaX, y: mediaY + 2, size: mediaIconSize, stroke: options.muted, opacity: 0.82 }),
    textElement({
      x: mediaX + mediaIconSize + 14,
      y: mediaY + mediaIconSize + 3,
      fill: options.muted,
      className: 'coverV2Media',
      text: truncateTextByUnits(mediaText, mediaUnits),
    }),
  )

  const ariaLabel = state === 'active'
    ? (profile.currentlyText || '当前状态') + ': ' + statusText + (mediaLine ? '. Listening: ' + mediaLine : '') + (steamLine ? '. Playing: ' + steamLine : '')
    : statusText

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + escapeAttr(ariaLabel) + '">',
    '<style>',
    'text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:0}',
    '.coverV2Name{font-size:' + Math.max(18, Math.min(48, Math.round(width * 0.034))) + 'px;font-weight:800;letter-spacing:-.02em}',
    '.coverV2Bio{font-size:' + Math.max(13, Math.min(30, Math.round(width * 0.022))) + 'px;font-weight:560}',
    '.coverV2Kicker{font-size:' + Math.max(12, Math.min(24, Math.round(width * 0.018))) + 'px;font-weight:700;letter-spacing:.02em}',
    '.coverV2Status{font-size:' + Math.max(18, Math.min(50, Math.round(width * 0.035))) + 'px;font-weight:780;letter-spacing:-.02em}',
    '.coverV2Device{font-size:' + Math.max(13, Math.min(30, Math.round(width * 0.022))) + 'px;font-weight:560}',
    '.coverV2Media{font-size:' + Math.max(14, Math.min(30, Math.round(width * 0.022))) + 'px;font-weight:600}',
    '.coverV2AvatarInitials{font-size:20px;font-weight:850}',
    '</style>',
    '<defs>' + defs.join('') + '</defs>',
    '<rect x="0.5" y="0.5" width="' + (width - 1) + '" height="' + (height - 1) + '" rx="' + options.radius + '" fill="' + options.bg + '" stroke="' + options.border + '" stroke-width="1.25"/>',
    ...nodes,
    '</svg>',
  ].join('')
}
