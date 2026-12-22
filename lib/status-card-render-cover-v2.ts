import 'server-only'

import { readPublicPluginCards } from '@/lib/plugin-card-display'
import {
  getDisplayStatusIcon,
  getInitials,
  getSectionTitle,
  resolveStatusCardRenderLines,
} from '@/lib/status-card-render-shared'
import { iconElement, textElement } from '@/lib/status-card-svg-elements'
import {
  escapeAttr,
  escapeXml,
  estimateTextUnits,
  truncateText,
  truncateTextByUnits,
} from '@/lib/status-card-text'
import type { PluginDisplayIcon } from '@/types/plugin-cards'
import type {
  StatusCardCoverRenderParams,
  StatusCardIcon,
  StatusCardOptions,
  StatusCardProfile,
  StatusCardState,
} from '@/types/status-card'

type CoverV2Metrics = {
  width: number
  height: number
  padding: number
  innerWidth: number
  heroHeight: number
  avatarSize: number
  avatarX: number
  avatarY: number
  avatarRingWidth: number
  headerX: number
  nameFontSize: number
  bioFontSize: number
  bodyTop: number
  kickerFontSize: number
  kickerBarWidth: number
  kickerBarHeight: number
  statusRowY: number
  statusBoxSize: number
  statusIconSize: number
  statusX: number
  statusFontSize: number
  deviceFontSize: number
  mediaCenterY: number
  mediaFontSize: number
  mediaIconSize: number
  mediaGap: number
}

function ClampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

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

function ResolvePluginStatus(
  activity: StatusCardCoverRenderParams['activity'],
): { text: string; icon: StatusCardIcon } | null {
  if (!activity) return null
  const row = readPublicPluginCards(activity.metadata).flatMap((card) => card.display.rows)[0]
  return row ? { text: row.text, icon: ResolvePluginStatusIcon(row.icon) } : null
}

function ComputeCoverV2Metrics(options: StatusCardOptions): CoverV2Metrics {
  const width = options.width
  const padding = ClampNumber(Math.round(width * 0.044), 22, 56)
  const innerWidth = width - padding * 2
  const heroRatio = options.showHeader ? 0.33 : 0.24
  const heroHeight = ClampNumber(Math.round(width * heroRatio), 144, 420)
  const avatarSize = options.showHeader && options.showAvatar
    ? ClampNumber(Math.round(width * 0.124), 56, 148)
    : 0
  const avatarRingWidth = avatarSize > 0 ? ClampNumber(Math.round(avatarSize * 0.036), 3, 5) : 0
  const avatarX = padding
  const avatarY = avatarSize > 0 ? Math.round(heroHeight * 0.44) : 0
  const headerX = avatarSize > 0
    ? avatarX + avatarSize + ClampNumber(Math.round(width * 0.028), 16, 36)
    : padding
  const nameFontSize = ClampNumber(Math.round(width * 0.038), 18, 46)
  const bioFontSize = ClampNumber(Math.round(width * 0.021), 12, 26)
  const kickerFontSize = ClampNumber(Math.round(width * 0.02), 12, 24)
  const kickerBarWidth = ClampNumber(Math.round(kickerFontSize * 0.25), 3.5, 6)
  const kickerBarHeight = Math.round(kickerFontSize * 1.08)
  const bodyTop = heroHeight + ClampNumber(Math.round(width * 0.012), 8, 16)
  const statusRowY = bodyTop + kickerBarHeight + ClampNumber(Math.round(width * 0.022), 14, 26)
  const statusBoxSize = ClampNumber(Math.round(width * 0.082), 52, 96)
  const statusIconSize = Math.round(statusBoxSize * 0.44)
  const statusX = padding + statusBoxSize + ClampNumber(Math.round(width * 0.024), 16, 30)
  const statusFontSize = ClampNumber(Math.round(width * 0.041), 18, 48)
  const deviceFontSize = ClampNumber(Math.round(width * 0.022), 12, 26)
  const mediaFontSize = ClampNumber(Math.round(width * 0.022), 13, 26)
  const mediaIconSize = Math.round(mediaFontSize * 1.1)
  const mediaGap = Math.round(mediaFontSize * 0.55)
  const statusRowBottom = statusRowY + statusBoxSize
  const minFooterBand = ClampNumber(Math.round(width * 0.095), 54, 108)
  const height = Math.max(options.height, statusRowBottom + minFooterBand)
  const mediaCenterY = Math.round(statusRowBottom + (height - statusRowBottom) * 0.54)

  return {
    width,
    height,
    padding,
    innerWidth,
    heroHeight,
    avatarSize,
    avatarX,
    avatarY,
    avatarRingWidth,
    headerX,
    nameFontSize,
    bioFontSize,
    bodyTop,
    kickerFontSize,
    kickerBarWidth,
    kickerBarHeight,
    statusRowY,
    statusBoxSize,
    statusIconSize,
    statusX,
    statusFontSize,
    deviceFontSize,
    mediaCenterY,
    mediaFontSize,
    mediaIconSize,
    mediaGap,
  }
}

function BuildCoverV2Defs(options: StatusCardOptions, metrics: CoverV2Metrics): string {
  const { width, height, avatarX, avatarY, avatarSize } = metrics
  const cx = avatarX + avatarSize / 2
  const cy = avatarY + avatarSize / 2

  return [
    '<linearGradient id="coverV2Fallback" x1="0" y1="0" x2="1" y2="1">',
    `<stop offset="0%" stop-color="${options.accent}" stop-opacity="0.82"/>`,
    `<stop offset="100%" stop-color="${options.muted}" stop-opacity="0.72"/>`,
    '</linearGradient>',
    '<linearGradient id="coverV2Fade" x1="0" y1="0" x2="0" y2="1">',
    `<stop offset="0%" stop-color="${options.bg}" stop-opacity="0"/>`,
    `<stop offset="44%" stop-color="${options.bg}" stop-opacity="0"/>`,
    `<stop offset="62%" stop-color="${options.bg}" stop-opacity="0.14"/>`,
    `<stop offset="76%" stop-color="${options.bg}" stop-opacity="0.48"/>`,
    `<stop offset="89%" stop-color="${options.bg}" stop-opacity="0.86"/>`,
    `<stop offset="98%" stop-color="${options.bg}" stop-opacity="1"/>`,
    `<stop offset="100%" stop-color="${options.bg}" stop-opacity="1"/>`,
    '</linearGradient>',
    '<filter id="coverV2AvatarShadow" x="-28%" y="-28%" width="156%" height="156%">',
    '<feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#0F172A" flood-opacity="0.22"/>',
    '</filter>',
    '<filter id="coverV2TextShadow" x="-16%" y="-40%" width="132%" height="180%">',
    '<feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0F172A" flood-opacity="0.34"/>',
    '</filter>',
    `<clipPath id="coverV2AvatarClip"><circle cx="${cx}" cy="${cy}" r="${avatarSize / 2}"/></clipPath>`,
    `<clipPath id="coverV2CardClip"><rect x="0" y="0" width="${width}" height="${height}" rx="${options.radius}"/></clipPath>`,
  ].join('')
}

function BuildCoverV2HeaderNodes({
  options,
  profile,
  avatarDataUri,
  state,
  metrics,
}: {
  options: StatusCardOptions
  profile: StatusCardProfile
  avatarDataUri?: string | null
  state: StatusCardState
  metrics: CoverV2Metrics
}): string[] {
  const nodes: string[] = []
  const { avatarSize, avatarX, avatarY, avatarRingWidth, headerX, nameFontSize, bioFontSize } = metrics
  const avatarRadius = avatarSize / 2
  const avatarCenterX = avatarX + avatarRadius
  const avatarCenterY = avatarY + avatarRadius

  if (avatarSize > 0) {
    nodes.push(
      `<circle cx="${avatarCenterX}" cy="${avatarCenterY}" r="${avatarRadius + avatarRingWidth}" fill="#FFFFFF" filter="url(#coverV2AvatarShadow)"/>`,
    )
    if (avatarDataUri) {
      nodes.push(
        `<image href="${escapeAttr(avatarDataUri)}" x="${avatarX}" y="${avatarY}" width="${avatarSize}" height="${avatarSize}" preserveAspectRatio="xMidYMid slice" clip-path="url(#coverV2AvatarClip)"/>`,
      )
    } else {
      nodes.push(
        `<circle cx="${avatarCenterX}" cy="${avatarCenterY}" r="${avatarRadius}" fill="${options.accent}" opacity="0.18"/>`,
        `<text x="${avatarCenterX}" y="${avatarCenterY}" fill="${options.accent}" class="coverV2AvatarInitials" text-anchor="middle" dominant-baseline="central">${escapeXml(getInitials(profile.name))}</text>`,
      )
    }

    const dotR = ClampNumber(Math.round(avatarSize * 0.098), 6, 12)
    const dotX = Math.round(avatarCenterX + avatarRadius * 0.72)
    const dotY = Math.round(avatarCenterY + avatarRadius * 0.72)
    const dotStroke = ClampNumber(Math.round(dotR * 0.34), 2.5, 4)
    nodes.push(
      `<circle cx="${dotX}" cy="${dotY}" r="${dotR}" fill="${state === 'active' ? options.accent : options.muted}" stroke="#FFFFFF" stroke-width="${dotStroke}"/>`,
    )
  }

  if (!options.showHeader) return nodes

  const headerAvailableWidth = Math.max(80, metrics.width - headerX - metrics.padding)
  const nameMaxUnits = Math.max(12, Math.floor(headerAvailableWidth / (nameFontSize * 0.56)))
  const bioMaxUnits = Math.max(16, Math.floor(headerAvailableWidth / (bioFontSize * 0.56)))
  const hasBio = Boolean(options.showBio && profile.bio)
  const textAnchorY = avatarSize > 0 ? avatarCenterY : Math.round(metrics.heroHeight * 0.56)
  const nameY = hasBio
    ? textAnchorY - Math.round(bioFontSize * 0.32)
    : textAnchorY + Math.round(nameFontSize * 0.32)

  if (options.showName) {
    nodes.push(
      textElement({
        x: headerX,
        y: nameY,
        fill: '#FFFFFF',
        className: 'coverV2Name',
        text: truncateTextByUnits(profile.name || 'Waken', nameMaxUnits),
        filter: 'url(#coverV2TextShadow)',
      }),
    )
  }
  if (hasBio) {
    const bioY = options.showName
      ? nameY + Math.round(bioFontSize * 1.78)
      : textAnchorY + Math.round(bioFontSize * 0.32)
    nodes.push(
      textElement({
        x: headerX,
        y: bioY,
        fill: '#FFFFFF',
        opacity: 0.9,
        className: 'coverV2Bio',
        text: truncateTextByUnits(profile.bio, bioMaxUnits),
        filter: 'url(#coverV2TextShadow)',
      }),
    )
  }

  return nodes
}

function BuildCoverV2BodyNodes({
  options,
  metrics,
  sectionTitle,
  statusText,
  displayStatusIcon,
  deviceLine,
  mediaText,
}: {
  options: StatusCardOptions
  metrics: CoverV2Metrics
  sectionTitle: string
  statusText: string
  displayStatusIcon: StatusCardIcon
  deviceLine: string
  mediaText: string
}): string[] {
  const {
    width,
    padding,
    innerWidth,
    bodyTop,
    kickerBarWidth,
    kickerBarHeight,
    statusRowY,
    statusBoxSize,
    statusIconSize,
    statusX,
    statusFontSize,
    deviceFontSize,
    mediaCenterY,
    mediaFontSize,
    mediaIconSize,
    mediaGap,
  } = metrics

  const kickerGap = ClampNumber(Math.round(width * 0.011), 8, 14)
  const kickerCenterY = bodyTop + kickerBarHeight / 2
  const statusCenterY = statusRowY + statusBoxSize / 2
  const statusAvailableWidth = Math.max(80, width - statusX - padding)
  const statusUnits = Math.max(14, Math.floor(statusAvailableWidth / (statusFontSize * 0.56)))
  const deviceUnits = Math.max(18, Math.floor(statusAvailableWidth / (deviceFontSize * 0.56)))

  const nodes: string[] = [
    `<rect x="${padding}" y="${bodyTop}" width="${kickerBarWidth}" height="${kickerBarHeight}" rx="${kickerBarWidth / 2}" fill="${options.accent}"/>`,
    textElement({
      x: Math.round(padding + kickerBarWidth + kickerGap),
      y: kickerCenterY,
      fill: options.muted,
      className: 'coverV2Kicker',
      text: truncateText(sectionTitle, Math.max(12, Math.floor(innerWidth / 8))),
      dominantBaseline: 'central',
    }),
    `<rect x="${padding}" y="${statusRowY}" width="${statusBoxSize}" height="${statusBoxSize}" rx="${Math.round(statusBoxSize * 0.27)}" fill="${options.accent}" opacity="0.11"/>`,
    iconElement({
      type: displayStatusIcon,
      x: padding + Math.round((statusBoxSize - statusIconSize) / 2),
      y: statusRowY + Math.round((statusBoxSize - statusIconSize) / 2),
      size: statusIconSize,
      stroke: options.fg,
      opacity: 0.82,
    }),
    textElement({
      x: statusX,
      y: deviceLine ? statusCenterY - Math.round(deviceFontSize * 0.65) : statusCenterY,
      fill: options.fg,
      className: 'coverV2Status',
      text: truncateTextByUnits(statusText, statusUnits),
      dominantBaseline: 'central',
    }),
  ]

  if (deviceLine) {
    nodes.push(
      textElement({
        x: statusX,
        y: statusCenterY + Math.round(statusFontSize * 0.62),
        fill: options.muted,
        className: 'coverV2Device',
        text: truncateTextByUnits(deviceLine, deviceUnits),
        dominantBaseline: 'central',
      }),
    )
  }

  const maxMediaUnits = Math.max(
    14,
    Math.floor((innerWidth - mediaIconSize - mediaGap) / (mediaFontSize * 0.56)),
  )
  const renderedMediaText = truncateTextByUnits(mediaText, maxMediaUnits)
  const estimatedMediaTextWidth = Math.round(
    estimateTextUnits(renderedMediaText) * mediaFontSize * 0.54,
  )
  const mediaGroupWidth = mediaIconSize + mediaGap + estimatedMediaTextWidth
  const mediaStartX = Math.max(padding, Math.round((width - mediaGroupWidth) / 2))

  nodes.push(
    iconElement({
      type: 'music',
      x: mediaStartX,
      y: Math.round(mediaCenterY - mediaIconSize / 2),
      size: mediaIconSize,
      stroke: options.muted,
      opacity: 0.86,
    }),
    textElement({
      x: mediaStartX + mediaIconSize + mediaGap,
      y: mediaCenterY,
      fill: options.muted,
      className: 'coverV2Media',
      text: renderedMediaText,
      dominantBaseline: 'central',
    }),
  )

  return nodes
}

/** A spacious cover card with a softly feathered hero, one current status, and a centered media footer. */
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
  const metrics = ComputeCoverV2Metrics(options)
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

  const nodes: string[] = [
    '<g clip-path="url(#coverV2CardClip)">',
    coverDataUri
      ? `<image href="${escapeAttr(coverDataUri)}" x="0" y="0" width="${metrics.width}" height="${metrics.heroHeight}" preserveAspectRatio="xMidYMid slice"/>`
      : `<rect x="0" y="0" width="${metrics.width}" height="${metrics.heroHeight}" fill="url(#coverV2Fallback)"/>`,
    `<rect x="0" y="0" width="${metrics.width}" height="${metrics.heroHeight + 2}" fill="url(#coverV2Fade)"/>`,
    '</g>',
    ...BuildCoverV2HeaderNodes({
      options,
      profile,
      avatarDataUri,
      state,
      metrics,
    }),
    ...BuildCoverV2BodyNodes({
      options,
      metrics,
      sectionTitle,
      statusText,
      displayStatusIcon,
      deviceLine,
      mediaText,
    }),
  ]

  const ariaLabel = state === 'active'
    ? `${profile.currentlyText || '当前状态'}: ${statusText}${mediaLine ? `. Listening: ${mediaLine}` : ''}${steamLine ? `. Playing: ${steamLine}` : ''}`
    : statusText

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${metrics.width}" height="${metrics.height}" viewBox="0 0 ${metrics.width} ${metrics.height}" role="img" aria-label="${escapeAttr(ariaLabel)}">`,
    '<style>',
    'text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif;letter-spacing:0}',
    `.coverV2Name{font-size:${metrics.nameFontSize}px;font-weight:700;letter-spacing:-.02em}`,
    `.coverV2Bio{font-size:${metrics.bioFontSize}px;font-weight:500}`,
    `.coverV2Kicker{font-size:${metrics.kickerFontSize}px;font-weight:600;letter-spacing:.01em}`,
    `.coverV2Status{font-size:${metrics.statusFontSize}px;font-weight:760;letter-spacing:-.02em}`,
    `.coverV2Device{font-size:${metrics.deviceFontSize}px;font-weight:500}`,
    `.coverV2Media{font-size:${metrics.mediaFontSize}px;font-weight:550}`,
    `.coverV2AvatarInitials{font-size:${ClampNumber(Math.round(metrics.avatarSize * 0.28), 16, 36)}px;font-weight:800}`,
    '</style>',
    `<defs>${BuildCoverV2Defs(options, metrics)}</defs>`,
    `<rect x="0.5" y="0.5" width="${metrics.width - 1}" height="${metrics.height - 1}" rx="${options.radius}" fill="${options.bg}" stroke="${options.border}" stroke-width="1.25"/>`,
    ...nodes,
    '</svg>',
  ].join('')
}
