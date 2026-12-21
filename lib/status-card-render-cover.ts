import 'server-only'

import { STATUS_CARD_DEFAULT_FOOTER_TEXT } from '@/constants/status-card'
import {
  getDisplayDeviceIcon,
  getDisplayStatusIcon,
  getInitials,
  getSectionTitle,
  resolveStatusCardRenderLines,
} from '@/lib/status-card-render-shared'
import {
  iconElement,
  linkElement,
  multilineTextElement,
  textElement,
} from '@/lib/status-card-svg-elements'
import {
  escapeAttr,
  escapeXml,
  truncateText,
  truncateTextByUnits,
  wrapTextLines,
} from '@/lib/status-card-text'
import type { StatusCardCoverRenderParams } from '@/types/status-card'

export function renderCoverStatusCardSvg({
  options,
  profile,
  activity,
  avatarDataUri,
  coverDataUri,
  inClassStatusActive = false,
  inClassOccurrence,
  statusPageUrl,
  state,
}: StatusCardCoverRenderParams): string {
  const width = options.width
  const padding = 24
  const innerWidth = width - padding * 2
  const coverHeight = Math.max(140, Math.min(190, Math.round(Math.max(options.height, 420) * 0.35)))
  const avatarSize = options.showHeader && options.showAvatar ? 64 : 0
  const avatarX = padding
  const avatarY = coverHeight - Math.round(avatarSize * 0.5)
  const fullTextMaxChars = Math.max(18, Math.floor(innerWidth / 8))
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
  const statusIcon = getDisplayStatusIcon({
    state,
    activity,
    statusLine,
    shouldPrioritizeGame,
    shouldUseInClassStatus,
    inactiveFallback: 'hourglass',
  }) ?? 'hourglass'
  const sectionTitle = getSectionTitle(
    state,
    truncateText(profile.currentlyText || '当前状态', fullTextMaxChars),
  )
  const metaItems = [
    ...(mediaLine ? [{ icon: 'music' as const, text: mediaLine }] : []),
    ...(steamLine && !shouldPrioritizeGame ? [{ icon: 'gamepad' as const, text: steamLine }] : []),
  ]
  const noteLines =
    options.showHeader && options.showNote && profile.note
      ? wrapTextLines(profile.note, Math.max(24, Math.floor(innerWidth / 7.4)), 2)
      : []
  const bodyTop = coverHeight + (avatarSize > 0 ? 58 : 26) + (noteLines.length > 0 ? noteLines.length * 18 + 16 : 0)
  const statusHeight = deviceLine ? 104 : 84
  const metaStart = bodyTop + statusHeight + (metaItems.length > 0 ? 18 : 0)
  const metaHeight = metaItems.length > 0 ? 18 + metaItems.length * 31 : 0
  const footerY = metaItems.length > 0
    ? metaStart + metaHeight + 34
    : bodyTop + statusHeight + 28
  const height = Math.max(options.height, footerY + padding)
  const statusText = statusLine || sectionTitle
  const defs: string[] = [
    '<linearGradient id="coverFallback" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="' + options.accent + '" stop-opacity="0.82"/>',
    '<stop offset="100%" stop-color="' + options.muted + '" stop-opacity="0.72"/>',
    '</linearGradient>',
    '<linearGradient id="coverShade" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0%" stop-color="#0F172A" stop-opacity="0.05"/>',
    '<stop offset="72%" stop-color="#0F172A" stop-opacity="0.36"/>',
    '<stop offset="100%" stop-color="' + options.bg + '" stop-opacity="1"/>',
    '</linearGradient>',
    '<filter id="coverAvatarShadow" x="-28%" y="-28%" width="156%" height="156%">',
    '<feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#0F172A" flood-opacity="0.22"/>',
    '</filter>',
    '<clipPath id="coverAvatarClip"><circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + avatarSize / 2 + '"/></clipPath>',
    '<clipPath id="coverCardClip"><rect x="0" y="0" width="' + width + '" height="' + height + '" rx="' + options.radius + '"/></clipPath>',
  ]
  const nodes: string[] = [
    '<g clip-path="url(#coverCardClip)">',
    coverDataUri
      ? '<image href="' + escapeAttr(coverDataUri) + '" x="0" y="0" width="' + width + '" height="' + coverHeight + '" preserveAspectRatio="xMidYMid slice"/>'
      : '<rect x="0" y="0" width="' + width + '" height="' + coverHeight + '" fill="url(#coverFallback)"/>',
    '<rect x="0" y="0" width="' + width + '" height="' + coverHeight + '" fill="url(#coverShade)"/>',
    '</g>',
  ]

  if (avatarSize > 0) {
    nodes.push(
      '<circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + (avatarSize / 2 + 4) + '" fill="' + options.bg + '" filter="url(#coverAvatarShadow)"/>',
    )
    if (avatarDataUri) {
      nodes.push(
        '<image href="' + escapeAttr(avatarDataUri) + '" x="' + avatarX + '" y="' + avatarY + '" width="' + avatarSize + '" height="' + avatarSize + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#coverAvatarClip)"/>',
      )
    } else {
      nodes.push(
        '<circle cx="' + (avatarX + avatarSize / 2) + '" cy="' + (avatarY + avatarSize / 2) + '" r="' + avatarSize / 2 + '" fill="' + options.accent + '" opacity="0.16"/>',
        '<text x="' + (avatarX + avatarSize / 2) + '" y="' + (avatarY + 42) + '" fill="' + options.accent + '" class="coverAvatarInitials" text-anchor="middle">' + escapeXml(getInitials(profile.name)) + '</text>',
      )
    }
    nodes.push(
      '<circle cx="' + (avatarX + avatarSize - 7) + '" cy="' + (avatarY + avatarSize - 9) + '" r="7" fill="' + (state === 'active' ? options.accent : options.muted) + '" stroke="' + options.bg + '" stroke-width="3"/>',
    )
  }

  if (options.showHeader) {
    const headerX = avatarSize > 0 ? avatarX + avatarSize + 16 : padding
    const headerY = coverHeight - (profile.bio && options.showBio ? 43 : 26)
    const headerMaxChars = Math.max(14, Math.floor((width - headerX - padding) / 8))
    if (options.showName) {
      nodes.push(textElement({
        x: headerX,
        y: headerY,
        fill: '#FFFFFF',
        className: 'coverName',
        text: truncateText(profile.name || 'Waken', headerMaxChars),
      }))
    }
    if (options.showBio && profile.bio) {
      nodes.push(textElement({
        x: headerX,
        y: headerY + 21,
        fill: '#FFFFFF',
        className: 'coverBio',
        text: truncateText(profile.bio, headerMaxChars),
      }))
    }
  }

  if (noteLines.length > 0) {
    nodes.push(multilineTextElement({
      x: padding,
      y: coverHeight + (avatarSize > 0 ? 66 : 28),
      fill: options.muted,
      className: 'coverNote',
      lines: noteLines,
      lineHeight: 18,
    }))
  }

  const accentLineY = bodyTop + 9
  nodes.push('<rect x="' + padding + '" y="' + accentLineY + '" width="5" height="24" rx="2.5" fill="' + options.accent + '"/>')
  nodes.push(textElement({
    x: padding + 18,
    y: bodyTop + 27,
    fill: options.muted,
    className: 'coverKicker',
    text: sectionTitle,
  }))

  const statusRowY = bodyTop + 42
  nodes.push(
    '<rect x="' + padding + '" y="' + statusRowY + '" width="52" height="52" rx="16" fill="' + options.accent + '" opacity="0.10"/>',
  )
  nodes.push(iconElement({
    type: statusIcon,
    x: padding + 18,
    y: statusRowY + 18,
    size: 16,
    stroke: options.accent,
    opacity: 0.76,
  }))
  const statusX = padding + 76
  const statusUnits = Math.max(18, Math.floor((innerWidth - 76) / 8.8))
  nodes.push(textElement({
    x: statusX,
    y: statusRowY + 31,
    fill: options.fg,
    className: 'coverStatus',
    text: truncateTextByUnits(statusText, statusUnits),
  }))
  if (deviceLine) {
    nodes.push(textElement({
      x: statusX,
      y: statusRowY + 53,
      fill: options.muted,
      className: 'coverDevice',
      text: truncateTextByUnits(deviceLine, Math.max(18, Math.floor((innerWidth - 76) / 7.4))),
    }))
  }

  if (metaItems.length > 0) {
    nodes.push(
      '<line x1="' + padding + '" y1="' + metaStart + '" x2="' + (width - padding) + '" y2="' + metaStart + '" stroke="' + options.border + '" stroke-width="1" opacity="0.58"/>',
    )
  }
  let cursorY = metaStart
  for (const item of metaItems) {
    nodes.push(iconElement({
      type: item.icon,
      x: padding,
      y: cursorY + 9,
      size: 14,
      stroke: options.muted,
      opacity: 0.62,
    }))
    nodes.push(textElement({
      x: padding + 24,
      y: cursorY + 21,
      fill: options.muted,
      className: 'coverMeta',
      text: truncateTextByUnits(item.text, Math.max(18, Math.floor((innerWidth - 28) / 7.4))),
    }))
    cursorY += 31
  }

  nodes.push(
    '<line x1="' + padding + '" y1="' + (footerY - 18) + '" x2="' + (width - padding) + '" y2="' + (footerY - 18) + '" stroke="' + options.border + '" stroke-width="1" opacity="0.52"/>',
  )
  nodes.push(linkElement(
    statusPageUrl,
    textElement({
      x: padding,
      y: footerY,
      fill: options.muted,
      className: 'coverFooter',
      text: truncateText(STATUS_CARD_DEFAULT_FOOTER_TEXT, fullTextMaxChars),
    }),
  ))

  const ariaLabel = state === 'active'
    ? (profile.currentlyText || '当前状态') + ': ' + statusText + (mediaLine ? '. Listening: ' + mediaLine : '') + (steamLine ? '. Playing: ' + steamLine : '')
    : statusText

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + escapeAttr(ariaLabel) + '">',
    '<style>',
    'text{font-family:"SF Pro Rounded","Segoe UI",ui-rounded,-apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:0}',
    '.coverName{font-size:18px;font-weight:800;letter-spacing:-.01em}',
    '.coverBio,.coverNote{font-size:13px;font-weight:560}',
    '.coverKicker{font-size:12px;font-weight:700;letter-spacing:.02em}',
    '.coverStatus{font-size:18px;font-weight:780;letter-spacing:-.01em}',
    '.coverDevice{font-size:13px;font-weight:560}',
    '.coverMeta{font-size:13px;font-weight:560}',
    '.coverFooter{font-size:10.5px;font-weight:700;letter-spacing:.03em}',
    '.coverAvatarInitials{font-size:19px;font-weight:850}',
    '</style>',
    '<defs>' + defs.join('') + '</defs>',
    '<rect x="0.5" y="0.5" width="' + (width - 1) + '" height="' + (height - 1) + '" rx="' + options.radius + '" fill="' + options.bg + '" stroke="' + options.border + '" stroke-width="1.25"/>',
    ...nodes,
    '</svg>',
  ].join('')
}
