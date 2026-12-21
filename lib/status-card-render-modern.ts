import 'server-only'

import { STATUS_CARD_DEFAULT_FOOTER_TEXT } from '@/constants/status-card'
import { readPublicPluginCards } from '@/lib/plugin-card-display'
import {
  getDisplayDeviceIcon,
  getDisplayStatusIcon,
  getInitials,
  getSectionTitle,
  resolveStatusCardRenderLines,
} from '@/lib/status-card-render-shared'
import { iconElement, linkElement, textElement } from '@/lib/status-card-svg-elements'
import {
  escapeAttr,
  escapeXml,
  truncateTextByUnits,
  wrapTextLines,
} from '@/lib/status-card-text'
import type { StatusCardIcon, StatusCardRenderBaseParams } from '@/types/status-card'

// The modern styles share one language: a single surface without outlines or
// divider lines, tonal blocks instead of boxes, and soft type.
const FONT = 'text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:0}'
const CAPSULE_HEIGHT = 64
const UNITS_PER_PX = 1 / 8

type Lines = ReturnType<typeof resolveStatusCardRenderLines>
type MetaRow = { icon: StatusCardIcon; text: string }

/** Plugin row icons drawn with the closest SVG card icon. */
const PLUGIN_ICON_MAP: Partial<Record<string, StatusCardIcon>> = {
  music: 'music',
  headphones: 'music',
  'gamepad-2': 'gamepad',
  'book-open': 'bookOpen',
  moon: 'moon',
  smartphone: 'mobile',
  laptop: 'desktop',
  monitor: 'desktop',
}

function readLines(params: StatusCardRenderBaseParams): Lines {
  return resolveStatusCardRenderLines({
    options: params.options,
    activity: params.activity,
    state: params.state,
    inClassStatusActive: params.inClassStatusActive ?? false,
    inClassOccurrence: params.inClassOccurrence,
  })
}

function statusIconOf(params: StatusCardRenderBaseParams, lines: Lines): StatusCardIcon {
  return getDisplayStatusIcon({
    state: params.state,
    activity: params.activity,
    statusLine: lines.statusLine,
    shouldPrioritizeGame: lines.shouldPrioritizeGame,
    shouldUseInClassStatus: lines.shouldUseInClassStatus,
    inactiveFallback: params.state === 'locked' ? 'lock' : 'moon',
  }) ?? 'app'
}

function metaRows(params: StatusCardRenderBaseParams, lines: Lines, withDevice: boolean): MetaRow[] {
  const rows: MetaRow[] = []
  if (withDevice && params.state === 'active' && lines.deviceLine) {
    rows.push({ icon: getDisplayDeviceIcon(params.state, lines.deviceLine, params.activity), text: lines.deviceLine })
  }
  if (lines.mediaLine) rows.push({ icon: 'music', text: lines.mediaLine })
  if (lines.steamLine && !lines.shouldPrioritizeGame) rows.push({ icon: 'gamepad', text: lines.steamLine })
  for (const card of readPublicPluginCards(params.activity?.metadata)) {
    for (const row of card.display.rows) {
      rows.push({ icon: (row.icon && PLUGIN_ICON_MAP[row.icon]) || 'app', text: row.detail ? `${row.text}  ${row.detail}` : row.text })
    }
  }
  return rows
}

function ariaLabelOf(params: StatusCardRenderBaseParams, lines: Lines): string {
  if (params.state !== 'active') return lines.statusLine
  const title = params.profile.currentlyText || '当前状态'
  const playing = lines.steamLine ? `. Playing: ${lines.steamLine}` : ''
  const listening = lines.mediaLine ? `. Listening: ${lines.mediaLine}` : ''
  return `${title}: ${lines.statusLine}${playing}${listening}`
}

/** Circular avatar (or initials) with an online dot ringed in the card color. */
function avatarNodes(params: StatusCardRenderBaseParams, cx: number, cy: number, size: number, id: string) {
  const { options, profile, avatarDataUri, state } = params
  const r = size / 2
  const defs = [`<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`]
  const nodes = [`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${options.accent}" opacity="0.14"/>`]
  nodes.push(avatarDataUri
    ? `<image href="${escapeAttr(avatarDataUri)}" x="${cx - r}" y="${cy - r}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`
    : `<text x="${cx}" y="${cy}" fill="${options.accent}" class="initials" text-anchor="middle" dominant-baseline="central">${escapeXml(getInitials(profile.name))}</text>`)
  const dot = Math.max(4, Math.round(size * 0.11))
  const offset = r * 0.72
  nodes.push(`<circle cx="${cx + offset}" cy="${cy + offset}" r="${dot}" fill="${state === 'active' ? options.accent : options.muted}" stroke="${options.bg}" stroke-width="3"/>`)
  return { defs, nodes }
}

function svgDocument(params: StatusCardRenderBaseParams, lines: Lines, width: number, height: number, styles: string[], defs: string[], nodes: string[]) {
  const { options } = params
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeAttr(ariaLabelOf(params, lines))}">`,
    `<style>${FONT}${styles.join('')}</style>`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    `<rect width="${width}" height="${height}" rx="${Math.min(options.radius, height / 2)}" fill="${options.bg}"/>`,
    ...nodes,
    '</svg>',
  ].join('')
}

function footerNode(params: StatusCardRenderBaseParams, x: number, y: number, maxWidth: number, anchor: 'start' | 'end' = 'start') {
  return linkElement(params.statusPageUrl, textElement({
    x,
    y,
    fill: params.options.muted,
    className: 'footer',
    anchor,
    text: truncateTextByUnits(STATUS_CARD_DEFAULT_FOOTER_TEXT, Math.floor(maxWidth * UNITS_PER_PX * 1.2)),
  }))
}

/** 一体卡: profile on top, one tonal block with the status and its device. */
export function renderUnibodyStatusCardSvg(params: StatusCardRenderBaseParams): string {
  const { options, profile } = params
  const width = options.width
  const padding = 22
  const inner = width - padding * 2
  const lines = readLines(params)
  const defs: string[] = []
  const nodes: string[] = []
  let y = padding

  if (options.showHeader) {
    const avatarSize = 44
    const textX = options.showAvatar ? padding + avatarSize + 12 : padding
    const textUnits = Math.floor((width - textX - padding) * UNITS_PER_PX)
    if (options.showAvatar) {
      const avatar = avatarNodes(params, padding + avatarSize / 2, y + avatarSize / 2, avatarSize, 'unibodyAvatar')
      defs.push(...avatar.defs)
      nodes.push(...avatar.nodes)
    }
    const hasBio = options.showBio && Boolean(profile.bio)
    if (options.showName) {
      nodes.push(textElement({ x: textX, y: y + (hasBio ? 19 : 27), fill: options.fg, className: 'name', text: truncateTextByUnits(profile.name || 'Waken', textUnits) }))
    }
    if (hasBio) {
      nodes.push(textElement({ x: textX, y: y + (options.showName ? 38 : 27), fill: options.muted, className: 'meta', text: truncateTextByUnits(profile.bio, textUnits) }))
    }
    y += options.showAvatar || hasBio ? avatarSize : 24
    if (options.showNote && profile.note) {
      const noteLines = wrapTextLines(profile.note, Math.floor(inner / 7), 2)
      noteLines.forEach((line, index) => {
        nodes.push(textElement({ x: padding, y: y + 22 + index * 18, fill: options.muted, className: 'meta', text: line }))
      })
      y += 10 + noteLines.length * 18
    }
    y += 16
  }

  const showDevice = params.state === 'active' && Boolean(lines.deviceLine)
  const blockHeight = showDevice ? 76 : 62
  const textX = padding + 62
  const textUnits = Math.floor((inner - 76) * UNITS_PER_PX)
  nodes.push(`<rect x="${padding}" y="${y}" width="${inner}" height="${blockHeight}" rx="14" fill="${options.accent}" opacity="0.09"/>`)
  nodes.push(`<circle cx="${padding + 32}" cy="${y + blockHeight / 2}" r="18" fill="${options.accent}" opacity="0.14"/>`)
  nodes.push(iconElement({ type: statusIconOf(params, lines), x: padding + 22, y: y + blockHeight / 2 - 10, size: 20, stroke: options.accent }))
  const titleY = showDevice ? y + 23 : y + 25
  nodes.push(textElement({ x: textX, y: titleY, fill: options.muted, className: 'label', text: getSectionTitle(params.state, profile.currentlyText || '当前状态') }))
  nodes.push(textElement({ x: textX, y: titleY + 21, fill: options.fg, className: 'status', text: truncateTextByUnits(lines.statusLine, textUnits) }))
  if (showDevice) {
    nodes.push(iconElement({ type: getDisplayDeviceIcon(params.state, lines.deviceLine, params.activity), x: textX, y: titleY + 30, size: 12, stroke: options.muted }))
    nodes.push(textElement({ x: textX + 17, y: titleY + 40, fill: options.muted, className: 'small', text: truncateTextByUnits(lines.deviceLine, textUnits - 3) }))
  }
  y += blockHeight

  const rows = metaRows(params, lines, false)
  rows.forEach((row, index) => {
    const rowY = y + 14 + index * 26
    nodes.push(iconElement({ type: row.icon, x: padding + 4, y: rowY + 2, size: 14, stroke: options.muted }))
    nodes.push(textElement({ x: padding + 28, y: rowY + 14, fill: options.fg, className: 'meta', text: truncateTextByUnits(row.text, Math.floor((inner - 28) * UNITS_PER_PX)) }))
  })
  y += rows.length ? 14 + rows.length * 26 : 0

  const height = Math.max(options.height, y + 46)
  nodes.push(footerNode(params, padding, height - padding + 4, inner))
  return svgDocument(params, lines, width, height, [
    '.name{font-size:16px;font-weight:700}',
    '.status{font-size:15px;font-weight:700}',
    '.label{font-size:11px;font-weight:600}',
    '.meta{font-size:13px;font-weight:500}',
    '.small{font-size:12px;font-weight:500}',
    '.footer{font-size:11px;font-weight:500}',
    '.initials{font-size:16px;font-weight:700}',
  ], defs, nodes)
}

/** 胶囊卡: one row, avatar, status and its device or track. A compact badge. */
export function renderCapsuleStatusCardSvg(params: StatusCardRenderBaseParams): string {
  const { options } = params
  const width = options.width
  const height = CAPSULE_HEIGHT
  const lines = readLines(params)
  const defs: string[] = []
  const nodes: string[] = []
  const lead = 12
  const avatarSize = 40
  if (options.showAvatar) {
    const avatar = avatarNodes(params, lead + avatarSize / 2, height / 2, avatarSize, 'capsuleAvatar')
    defs.push(...avatar.defs)
    nodes.push(...avatar.nodes)
  } else {
    nodes.push(`<circle cx="${lead + avatarSize / 2}" cy="${height / 2}" r="${avatarSize / 2}" fill="${options.accent}" opacity="0.14"/>`)
    nodes.push(iconElement({ type: statusIconOf(params, lines), x: lead + avatarSize / 2 - 10, y: height / 2 - 10, size: 20, stroke: options.accent }))
  }
  const textX = lead + avatarSize + 12
  const units = Math.floor((width - textX - 24) * UNITS_PER_PX)
  const second = metaRows(params, lines, true)[0]
  nodes.push(textElement({ x: textX, y: second ? 29 : 37, fill: options.fg, className: 'status', text: truncateTextByUnits(lines.statusLine, units) }))
  if (second) {
    nodes.push(iconElement({ type: second.icon, x: textX, y: 37, size: 12, stroke: options.muted }))
    nodes.push(textElement({ x: textX + 17, y: 47, fill: options.muted, className: 'small', text: truncateTextByUnits(second.text, units - 3) }))
  }
  return svgDocument(params, lines, width, height, [
    '.status{font-size:14px;font-weight:700}',
    '.small{font-size:12px;font-weight:500}',
    '.initials{font-size:15px;font-weight:700}',
  ], defs, [linkElement(params.statusPageUrl, `<g>${nodes.join('')}</g>`)])
}

/** 极简卡: type only. A large status line, a few meta rows, the name at the bottom. */
export function renderMinimalStatusCardSvg(params: StatusCardRenderBaseParams): string {
  const { options, profile } = params
  const width = options.width
  const padding = 24
  const inner = width - padding * 2
  const lines = readLines(params)
  const defs: string[] = []
  const nodes: string[] = []
  let y = padding + 12

  nodes.push(textElement({ x: padding, y, fill: options.accent, className: 'label', text: getSectionTitle(params.state, profile.currentlyText || '当前状态') }))
  const statusLines = wrapTextLines(lines.statusLine, Math.floor(inner / 10.5), 2)
  statusLines.forEach((line, index) => {
    nodes.push(textElement({ x: padding, y: y + 32 + index * 27, fill: options.fg, className: 'status', text: line }))
  })
  y += 32 + (statusLines.length - 1) * 27

  const rows = metaRows(params, lines, true)
  rows.forEach((row, index) => {
    const rowY = y + 16 + index * 24
    nodes.push(iconElement({ type: row.icon, x: padding, y: rowY + 2, size: 13, stroke: options.muted }))
    nodes.push(textElement({ x: padding + 21, y: rowY + 13, fill: options.muted, className: 'meta', text: truncateTextByUnits(row.text, Math.floor((inner - 21) * UNITS_PER_PX)) }))
  })
  y += rows.length ? 16 + rows.length * 24 : 0

  const footerY = y + 40
  if (options.showHeader && (options.showAvatar || options.showName)) {
    let nameX = padding
    if (options.showAvatar) {
      const avatar = avatarNodes(params, padding + 11, footerY - 4, 22, 'minimalAvatar')
      defs.push(...avatar.defs)
      nodes.push(...avatar.nodes.slice(0, 2))
      nameX += 30
    }
    if (options.showName) {
      nodes.push(textElement({ x: nameX, y: footerY + 1, fill: options.fg, className: 'name', text: truncateTextByUnits(profile.name || 'Waken', Math.floor((inner / 2) * UNITS_PER_PX)) }))
    }
  }
  nodes.push(footerNode(params, width - padding, footerY + 1, inner * 0.62, 'end'))
  const height = Math.max(options.height, footerY + padding)
  return svgDocument(params, lines, width, height, [
    '.label{font-size:11px;font-weight:700;letter-spacing:.04em}',
    '.status{font-size:20px;font-weight:700;letter-spacing:-.01em}',
    '.meta{font-size:13px;font-weight:500}',
    '.name{font-size:13px;font-weight:600}',
    '.footer{font-size:11px;font-weight:500}',
    '.initials{font-size:10px;font-weight:700}',
  ], defs, nodes)
}
