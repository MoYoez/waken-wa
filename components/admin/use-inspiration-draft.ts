import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { createLexicalTextContent } from '@/components/admin/lexical-editor'
import {
  INSPIRATION_DRAFT_STORAGE_KEY,
  INSPIRATION_DRAFT_STORAGE_KEY_V1,
} from '@/constants/inspiration-manager'
import { useIsClient } from '@/hooks/use-is-client'
import { lexicalTextContent } from '@/lib/inspiration-lexical'
import type {
  ActivityFeedData,
  ActivityFeedItem,
  AdminDeviceSummary,
  AdminInspirationEntry,
  InspirationDraft,
} from '@/types'

interface RestoredInspirationDraft {
  title: string
  content: string
  contentLexical: string
  imageDataUrl: string
  attachCurrentStatus: boolean
  attachStatusDeviceHash: string
  attachStatusActivityKey: string
  attachStatusIncludeDeviceInfo: boolean
}

/** Reads the saved draft (the v1 key is a fallback); `null` when absent or unreadable. */
function readStoredInspirationDraft(): RestoredInspirationDraft | null {
  try {
    const raw =
      localStorage.getItem(INSPIRATION_DRAFT_STORAGE_KEY) ||
      localStorage.getItem(INSPIRATION_DRAFT_STORAGE_KEY_V1)
    if (!raw) return null
    const draft = JSON.parse(raw) as Partial<InspirationDraft> & { attachStatusDeviceHashes?: unknown }
    const attachCurrentStatus = draft.attachCurrentStatus === true
    const deviceHashRaw =
      typeof draft.attachStatusDeviceHash === 'string'
        ? draft.attachStatusDeviceHash
        : Array.isArray(draft.attachStatusDeviceHashes)
          ? String(draft.attachStatusDeviceHashes.find((v) => typeof v === 'string') ?? '')
          : ''
    const contentLexical =
      typeof draft.contentLexical === 'string' && draft.contentLexical.trim()
        ? draft.contentLexical
        : createLexicalTextContent(typeof draft.content === 'string' ? draft.content : '')
    return {
      title: typeof draft.title === 'string' ? draft.title : '',
      content: typeof draft.content === 'string' ? draft.content : lexicalTextContent(contentLexical),
      contentLexical,
      imageDataUrl: typeof draft.imageDataUrl === 'string' ? draft.imageDataUrl : '',
      attachCurrentStatus,
      attachStatusDeviceHash: attachCurrentStatus ? deviceHashRaw.trim() : '',
      attachStatusActivityKey:
        attachCurrentStatus && typeof draft.attachStatusActivityKey === 'string' ? draft.attachStatusActivityKey : '',
      attachStatusIncludeDeviceInfo: attachCurrentStatus && draft.attachStatusIncludeDeviceInfo === true,
    }
  } catch {
    // Ignore broken local draft payload.
    return null
  }
}

interface UseInspirationDraftParams {
  inspirationDevices: AdminDeviceSummary[]
  publicActivityFeed: ActivityFeedData | null
  attachCurrentStatus: boolean
  setAttachCurrentStatus: (v: boolean) => void
  attachStatusDeviceHash: string
  setAttachStatusDeviceHash: (v: string | ((prev: string) => string)) => void
}

export function useInspirationDraft({
  inspirationDevices,
  publicActivityFeed,
  attachCurrentStatus,
  setAttachCurrentStatus,
  attachStatusDeviceHash,
  setAttachStatusDeviceHash,
}: UseInspirationDraftParams) {
  const formCardRef = useRef<HTMLDivElement>(null)
  const bodyImageInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [contentLexical, setContentLexical] = useState(() => createLexicalTextContent(''))
  const [imageDataUrl, setImageDataUrl] = useState<string>('')
  const [attachStatusActivityKey, setAttachStatusActivityKey] = useState('')
  const [attachStatusIncludeDeviceInfo, setAttachStatusIncludeDeviceInfo] = useState(false)
  const [statusSnapshotDraft, setStatusSnapshotDraft] = useState('')
  const [editingEntryId, setEditingEntryId] = useState<number | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [bodyImageBusy, setBodyImageBusy] = useState(false)

  // Restore the saved draft once on the client; localStorage is unavailable during SSR.
  // The auto-save effect below then rewrites it under the v2 key.
  const isClient = useIsClient()
  if (isClient && !draftReady) {
    setDraftReady(true)
    const restored = readStoredInspirationDraft()
    if (restored) {
      setTitle(restored.title)
      setImageDataUrl(restored.imageDataUrl)
      setAttachCurrentStatus(restored.attachCurrentStatus)
      setAttachStatusDeviceHash(restored.attachStatusDeviceHash)
      setAttachStatusActivityKey(restored.attachStatusActivityKey)
      setAttachStatusIncludeDeviceInfo(restored.attachStatusIncludeDeviceInfo)
      setStatusSnapshotDraft('')
      setContentLexical(restored.contentLexical)
      setContent(restored.content)
    }
  }

  // Draft persist effect (auto-save to localStorage)
  useEffect(() => {
    if (!draftReady) return

    const lexicalPlain = lexicalTextContent(contentLexical).trim()
    const hasDraft =
      title.trim().length > 0 ||
      content.trim().length > 0 ||
      lexicalPlain.length > 0 ||
      imageDataUrl.trim().length > 0 ||
      attachCurrentStatus ||
      attachStatusDeviceHash.trim().length > 0 ||
      attachStatusActivityKey.trim().length > 0 ||
      attachStatusIncludeDeviceInfo

    if (!hasDraft) {
      localStorage.removeItem(INSPIRATION_DRAFT_STORAGE_KEY)
      return
    }

    const payload: InspirationDraft = {
      title,
      content,
      contentLexical,
      imageDataUrl,
      attachCurrentStatus,
      attachStatusDeviceHash,
      attachStatusActivityKey: attachStatusActivityKey.trim() || undefined,
      attachStatusIncludeDeviceInfo: attachStatusIncludeDeviceInfo || undefined,
    }
    localStorage.setItem(INSPIRATION_DRAFT_STORAGE_KEY, JSON.stringify(payload))
  }, [
    attachCurrentStatus,
    attachStatusActivityKey,
    attachStatusDeviceHash,
    attachStatusIncludeDeviceInfo,
    content,
    contentLexical,
    draftReady,
    imageDataUrl,
    title,
  ])

  // Snapshot-related useMemo
  const selectedSnapshotDevice = useMemo(() => {
    if (!attachStatusDeviceHash) return null
    return inspirationDevices.find((d) => d.generatedHashKey === attachStatusDeviceHash) ?? null
  }, [attachStatusDeviceHash, inspirationDevices])

  const selectedSnapshotDeviceName = selectedSnapshotDevice?.displayName ?? ''

  const snapshotCandidates = useMemo(() => {
    if (!publicActivityFeed || !selectedSnapshotDeviceName) return []
    const deviceName = selectedSnapshotDeviceName
    const active = (publicActivityFeed.activeStatuses ?? []).filter((x) => x.device === deviceName)
    const recent = (publicActivityFeed.recentActivities ?? []).filter((x) => x.device === deviceName)
    const out: Array<{ key: string; group: 'active' | 'recent'; item: ActivityFeedItem }> = []
    for (const it of active) out.push({ key: `active:${String(it.id)}`, group: 'active', item: it })
    for (const it of recent) out.push({ key: `recent:${String(it.id)}`, group: 'recent', item: it })
    return out
  }, [publicActivityFeed, selectedSnapshotDeviceName])

  const selectedSnapshotCandidate = useMemo(() => {
    if (!attachStatusActivityKey) return null
    return snapshotCandidates.find((c) => c.key === attachStatusActivityKey) ?? null
  }, [attachStatusActivityKey, snapshotCandidates])

  // Pre-compute snapshot text on the client side from what's already loaded in the UI.
  // This text is sent directly to the server so it doesn't need to re-query the activity feed.
  const computedSnapshotText = useMemo(() => {
    if (!attachCurrentStatus || !attachStatusDeviceHash) return ''

    // Require explicit selection (UX requirement).
    const chosen = selectedSnapshotCandidate?.item ?? null
    if (!chosen) return ''

    const st = String(chosen.statusText ?? '').trim()
    const pn = String(chosen.processName ?? '').trim()
    const pt = chosen.processTitle != null ? String(chosen.processTitle).trim() : ''
    const base = st || (pt && pn ? `${pt} | ${pn}` : pn || pt || '')
    if (!base) return ''

    // Only append device info when the user explicitly enables it.
    if (!attachStatusIncludeDeviceInfo) return base

    const deviceName = String(selectedSnapshotDeviceName || chosen.device || '').trim()
    if (!deviceName) return base

    const battRaw =
      chosen.metadata && typeof chosen.metadata === 'object'
        ? (chosen.metadata as Record<string, unknown>).deviceBatteryPercent
        : null
    const batt = typeof battRaw === 'number' && Number.isFinite(battRaw) ? Math.round(battRaw) : null
    const suffix =
      batt !== null
        ? `(${deviceName} · ${batt}%)`
        : `(${deviceName})`

    return `${base} ${suffix}`.trim()
  }, [
    attachCurrentStatus,
    attachStatusDeviceHash,
    selectedSnapshotCandidate,
    selectedSnapshotDeviceName,
    attachStatusIncludeDeviceInfo,
  ])

  // Auto-pick a default candidate once data is loaded (still satisfies "must pick one"). Prefer active.
  if (attachCurrentStatus && attachStatusDeviceHash && !attachStatusActivityKey && snapshotCandidates.length > 0) {
    const preferred = snapshotCandidates.find((c) => c.group === 'active') ?? snapshotCandidates[0]
    setAttachStatusActivityKey(preferred.key)
  }

  const resetEditor = useCallback(() => {
    setTitle('')
    setContent('')
    setContentLexical(createLexicalTextContent(''))
    setImageDataUrl('')
    setAttachCurrentStatus(false)
    setAttachStatusDeviceHash('')
    setAttachStatusActivityKey('')
    setAttachStatusIncludeDeviceInfo(false)
    setStatusSnapshotDraft('')
    setEditingEntryId(null)
    localStorage.removeItem(INSPIRATION_DRAFT_STORAGE_KEY)
  }, [setAttachCurrentStatus, setAttachStatusDeviceHash])

  const handleEdit = useCallback((entry: AdminInspirationEntry) => {
    setEditingEntryId(entry.id)
    setTitle(entry.title ?? '')
    setContent(entry.content)
    setContentLexical(
      typeof entry.contentLexical === 'string' && entry.contentLexical.trim()
        ? entry.contentLexical
        : createLexicalTextContent(entry.content),
    )
    setImageDataUrl(entry.imageDataUrl ?? '')
    setAttachCurrentStatus(false)
    setAttachStatusDeviceHash('')
    setAttachStatusActivityKey('')
    setAttachStatusIncludeDeviceInfo(false)
    setStatusSnapshotDraft(entry.statusSnapshot ?? '')

    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [setAttachCurrentStatus, setAttachStatusDeviceHash])

  return {
    // Refs
    formCardRef,
    bodyImageInputRef,
    // Form state
    title,
    setTitle,
    content,
    setContent,
    contentLexical,
    setContentLexical,
    imageDataUrl,
    setImageDataUrl,
    attachCurrentStatus,
    setAttachCurrentStatus,
    attachStatusDeviceHash,
    setAttachStatusDeviceHash,
    attachStatusActivityKey,
    setAttachStatusActivityKey,
    attachStatusIncludeDeviceInfo,
    setAttachStatusIncludeDeviceInfo,
    statusSnapshotDraft,
    setStatusSnapshotDraft,
    editingEntryId,
    setEditingEntryId,
    draftReady,
    bodyImageBusy,
    setBodyImageBusy,
    // Computed values
    selectedSnapshotDevice,
    selectedSnapshotDeviceName,
    snapshotCandidates,
    selectedSnapshotCandidate,
    computedSnapshotText,
    // Callbacks
    resetEditor,
    handleEdit,
  }
}
