'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock3, Plus, Puzzle, Trash2 } from 'lucide-react'
import { useT } from 'next-i18next/client'
import { useState } from 'react'
import { toast } from 'sonner'

import { HelpTip } from '@/components/admin/help-tip'
import { CurrentStatusPluginCards } from '@/components/current-status-plugin-cards'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PLUGIN_CARD_DEFAULT_PRIORITY, PLUGIN_CARD_PRIORITY_MAX, PLUGIN_CARD_PRIORITY_MIN } from '@/constants/plugin-cards'
import { scopePluginCardCss } from '@/lib/plugin-card-display'
import { cn } from '@/lib/utils'
import type { DiscoveredPlugin, PluginCardRegistration, PluginCardStyleRegistration } from '@/types/plugin-cards'

type PluginCardsPayload = { discovered: DiscoveredPlugin[]; registrations: PluginCardRegistration[] }

const QUERY_KEY = ['admin', 'plugin-cards'] as const

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init)
  const json = await response.json()
  if (!response.ok || !json.success) throw new Error(json?.error || response.statusText)
  return json.data as T
}

/** Register reporter plugins: which cards visitors see, which raw fields are public, and each card's CSS. */
export function PluginCardsManager() {
  const { t } = useT('admin')
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => requestJson<PluginCardsPayload>('/api/admin/plugin-cards'),
  })

  if (query.isLoading) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  if (query.isError) return <p className="text-sm text-destructive">{t('pluginCards.loadFailed')}</p>

  const { discovered, registrations } = query.data!
  const ids = [...new Set([...registrations.map((item) => item.pluginId), ...discovered.map((item) => item.pluginId)])]
  if (ids.length === 0) {
    return (
      <div className="surface-group flex flex-col items-center gap-2 px-6 py-10 text-center">
        <Puzzle className="h-5 w-5 text-muted-foreground" aria-hidden />
        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          {t('pluginCards.empty')}
          <HelpTip>{t('pluginCards.emptyHint')}</HelpTip>
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="surface-group flex items-start gap-3 p-4">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Puzzle className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold text-foreground">{t('pluginCards.overviewTitle')}</p>
          <p className="text-xs leading-5 text-muted-foreground">{t('pluginCards.overviewHint')}</p>
        </div>
      </div>
      {ids.map((pluginId) => {
        const registration = registrations.find((item) => item.pluginId === pluginId) ?? null
        return (
          <PluginCardEditor
            key={`${pluginId}:${registration?.updatedAt ?? 'new'}`}
            pluginId={pluginId}
            registration={registration}
            discovered={discovered.find((item) => item.pluginId === pluginId) ?? null}
          />
        )
      })}
    </div>
  )
}

function PluginCardEditor({
  pluginId,
  registration,
  discovered,
}: {
  pluginId: string
  registration: PluginCardRegistration | null
  discovered: DiscoveredPlugin | null
}) {
  const { t } = useT('admin')
  const queryClient = useQueryClient()
  const [priority, setPriority] = useState(registration?.priority ?? PLUGIN_CARD_DEFAULT_PRIORITY)
  const [displayEnabled, setDisplayEnabled] = useState(registration?.displayEnabled ?? false)
  const [publicFields, setPublicFields] = useState(registration?.publicFields ?? [])
  const initialStyles = registration?.styles?.length
    ? registration.styles
    : [{ id: 'default', name: t('pluginCards.sharedStyle'), css: registration?.css ?? '', deviceIds: [], source: 'site' as const }]
  const [styles, setStyles] = useState<PluginCardStyleRegistration[]>(initialStyles)
  const [selectedStyleId, setSelectedStyleId] = useState(
    initialStyles.find((style) => style.source === 'site')?.id ?? initialStyles[0]?.id ?? 'default',
  )
  const fields = [...new Set([...(discovered?.fields ?? []), ...publicFields])].sort()
  const selectedStyle = styles.find((style) => style.id === selectedStyleId) ?? styles[0]
  const selectedCss = selectedStyle?.css ?? ''
  const scopedCss = scopePluginCardCss(pluginId, selectedCss)
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })

  const updateSelectedStyle = (patch: Partial<PluginCardStyleRegistration>) => {
    if (!selectedStyle) return
    setStyles((current) => current.map((style) => (style.id === selectedStyle.id ? { ...style, ...patch } : style)))
  }

  const addStyle = () => {
    const id = `style-${Date.now()}`
    setStyles((current) => [...current, { id, name: t('pluginCards.newStyle'), css: '', deviceIds: [] }])
    setSelectedStyleId(id)
  }

  const removeSelectedStyle = () => {
    if (!selectedStyle || styles.length <= 1) return
    const next = styles.filter((style) => style.id !== selectedStyle.id)
    setStyles(next)
    setSelectedStyleId(next[0]!.id)
  }

  const toggleStyleDevice = (deviceId: number) => {
    if (!selectedStyle) return
    const checked = selectedStyle.deviceIds.includes(deviceId)
    setStyles((current) => current.map((style) => {
      if (style.id === selectedStyle.id) {
        return {
          ...style,
          deviceIds: checked
            ? style.deviceIds.filter((id) => id !== deviceId)
            : [...style.deviceIds, deviceId],
        }
      }
      return checked ? style : { ...style, deviceIds: style.deviceIds.filter((id) => id !== deviceId) }
    }))
  }

  const stylesForSave = () => {
    const originalDefault = registration?.styles.find((style) => style.id === 'plugin-default' && style.source === 'plugin')
    const currentDefault = styles.find((style) => style.id === 'plugin-default' && style.source === 'plugin')
    if (!originalDefault || !currentDefault) return styles
    const changed =
      originalDefault.name !== currentDefault.name ||
      originalDefault.css !== currentDefault.css ||
      JSON.stringify(originalDefault.deviceIds) !== JSON.stringify(currentDefault.deviceIds)
    if (!changed) return styles
    const override = {
      ...currentDefault,
      id: `site-override-${Date.now()}`,
      name: currentDefault.name === originalDefault.name ? t('pluginCards.siteOverride') : currentDefault.name,
      source: 'site' as const,
    }
    return styles.map((style) => (style.id === currentDefault.id ? originalDefault : style)).concat(override)
  }

  const save = useMutation({
    mutationFn: () =>
      requestJson('/api/admin/plugin-cards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: (() => {
          const nextStyles = stylesForSave()
          const sharedStyles = nextStyles.filter((style) => style.deviceIds.length === 0)
          return JSON.stringify({
            pluginId,
            priority,
            displayEnabled,
            publicFields,
            css: sharedStyles[sharedStyles.length - 1]?.css ?? '',
            styles: nextStyles,
          })
        })(),
      }),
    onSuccess: () => {
      toast.success(t('pluginCards.saved'))
      void refresh()
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t('pluginCards.saveFailed')),
  })
  const unregister = useMutation({
    mutationFn: () => requestJson(`/api/admin/plugin-cards?pluginId=${encodeURIComponent(pluginId)}`, { method: 'DELETE' }),
    onSuccess: () => void refresh(),
  })

  const toggleField = (field: string) =>
    setPublicFields((current) => (current.includes(field) ? current.filter((item) => item !== field) : [...current, field]))

  return (
    <section className="surface-group overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-card/45 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Puzzle className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 className="flex flex-wrap items-center gap-2 font-mono text-sm font-semibold text-foreground">
              {pluginId}
              {registration ? null : (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-sans text-[11px] font-medium text-primary">
                  {t('pluginCards.new')}
                </span>
              )}
            </h3>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock3 className="size-3.5" aria-hidden />
              {discovered?.lastSeenAt
                ? t('pluginCards.lastSeen', { time: new Date(discovered.lastSeenAt).toLocaleString() })
                : t('pluginCards.notSeen')}
            </p>
          </div>
        </div>
        <Label htmlFor={`plugin-card-${pluginId}`} className="flex cursor-pointer items-center gap-3 rounded-full bg-background/60 px-3 py-2 font-normal shadow-sm">
          <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            {t('pluginCards.publicCard')}
            <HelpTip>{t('pluginCards.publicCardHelp')}</HelpTip>
          </span>
          <Switch id={`plugin-card-${pluginId}`} checked={displayEnabled} onCheckedChange={setDisplayEnabled} />
        </Label>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-3 rounded-lg bg-background/45 p-3">
          <Label htmlFor={`plugin-priority-${pluginId}`} className="flex items-center gap-1.5 text-sm">
            {t('pluginCards.priority')}
            <HelpTip>{t('pluginCards.priorityHelp')}</HelpTip>
          </Label>
          <Input
            id={`plugin-priority-${pluginId}`}
            type="number"
            min={PLUGIN_CARD_PRIORITY_MIN}
            max={PLUGIN_CARD_PRIORITY_MAX}
            step={1}
            value={priority}
            onChange={(event) => setPriority(Number(event.target.value))}
            className="w-28"
          />
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            {t('pluginCards.fields')}
            <HelpTip>{t('pluginCards.fieldsHelp')}</HelpTip>
          </Label>
          <div className="rounded-lg bg-background/45 p-2.5">
            {fields.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {fields.map((field) => (
                  <button
                    key={field}
                    type="button"
                    aria-pressed={publicFields.includes(field)}
                    onClick={() => toggleField(field)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 font-mono text-xs transition-colors',
                      publicFields.includes(field)
                        ? 'border-primary/20 bg-primary/15 text-primary'
                        : 'border-transparent bg-card/80 text-muted-foreground hover:border-border hover:text-foreground',
                    )}
                  >
                    {field}
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-1 py-0.5 text-xs text-muted-foreground">{t('pluginCards.noFields')}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 lg:col-span-2">
            <Label className="flex items-center gap-1.5">
              {t('pluginCards.styles')}
              <HelpTip>{t('pluginCards.stylesHelp')}</HelpTip>
            </Label>
            <div className="flex flex-wrap items-center gap-2">
              {styles.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  aria-pressed={style.id === selectedStyle?.id}
                  onClick={() => setSelectedStyleId(style.id)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs transition-colors',
                    style.id === selectedStyle?.id
                      ? 'border-primary/20 bg-primary/15 text-primary'
                      : 'border-transparent bg-background/60 text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                >
                  {style.name}
                  {style.source === 'plugin' ? (
                    <span className="ml-1.5 text-[10px] opacity-70">{t('pluginCards.pluginDefault')}</span>
                  ) : null}
                  <span className="ml-1.5 text-[10px] opacity-70">
                    {style.deviceIds.length === 0
                      ? t('pluginCards.sharedStyle')
                      : t('pluginCards.deviceCount', { count: style.deviceIds.length })}
                  </span>
                </button>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addStyle}>
                <Plus className="mr-1.5 size-3.5" aria-hidden />
                {t('pluginCards.addStyle')}
              </Button>
            </div>
            {selectedStyle ? (
              <div className="grid gap-3 rounded-lg bg-background/45 p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Input
                  value={selectedStyle.name}
                  aria-label={t('pluginCards.styleName')}
                  onChange={(event) => updateSelectedStyle({ name: event.target.value })}
                  placeholder={t('pluginCards.styleName')}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={styles.length <= 1 || selectedStyle.source === 'plugin'}
                  onClick={removeSelectedStyle}
                >
                  <Trash2 className="mr-1.5 size-3.5" aria-hidden />
                  {t('pluginCards.removeStyle')}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="space-y-2 lg:col-span-2">
            <Label className="flex items-center gap-1.5">
              {t('pluginCards.devices')}
              <HelpTip>{t('pluginCards.devicesHelp')}</HelpTip>
            </Label>
            <div className="rounded-lg bg-background/45 p-3">
              <p className="mb-2 text-xs text-muted-foreground">
                {selectedStyle?.deviceIds.length
                  ? t('pluginCards.selectedDeviceCount', { count: selectedStyle.deviceIds.length })
                  : t('pluginCards.sharedStyle')}
              </p>
              {discovered?.devices.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {discovered.devices.map((device) => (
                    <label key={device.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedStyle?.deviceIds.includes(device.id) ?? false}
                        onCheckedChange={() => toggleStyleDevice(device.id)}
                      />
                      <span className="min-w-0 truncate">{device.displayName}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('pluginCards.noDevices')}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`plugin-css-${pluginId}-${selectedStyle?.id ?? 'default'}`} className="flex items-center gap-1.5">
              {t('pluginCards.css')}
              <HelpTip>{t('pluginCards.cssHelp')}</HelpTip>
            </Label>
            <Textarea
              id={`plugin-css-${pluginId}-${selectedStyle?.id ?? 'default'}`}
              value={selectedCss}
              onChange={(event) => updateSelectedStyle({ css: event.target.value })}
              placeholder={t('pluginCards.cssPlaceholder')}
              rows={6}
              className="min-h-40 resize-y font-mono text-xs placeholder:font-sans"
            />
            {selectedCss.trim() && !scopedCss ? <p className="text-xs text-destructive">{t('pluginCards.cssInvalid')}</p> : null}
          </div>
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              {t('pluginCards.preview')}
              {discovered?.cards.length ? <HelpTip>{t('pluginCards.cards', { names: discovered.cards.join(', ') })}</HelpTip> : null}
            </Label>
            {discovered?.sample ? (
              <div className="min-h-40 rounded-lg bg-card/80 p-3 shadow-sm" data-plugin-card-host={pluginId}>
                {scopedCss ? <style dangerouslySetInnerHTML={{ __html: scopedCss }} /> : null}
                <CurrentStatusPluginCards cards={[{ pluginId, display: discovered.sample }]} />
              </div>
            ) : (
              <div className="flex min-h-40 items-center rounded-lg bg-card/80 px-3">
                <p className="text-xs text-muted-foreground">{t('pluginCards.noPreview')}</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border/50 pt-4">
          {registration ? (
            <Button type="button" variant="outline" disabled={unregister.isPending} onClick={() => unregister.mutate()}>
              {t('pluginCards.unregister')}
            </Button>
          ) : null}
          <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('pluginCards.saving') : t('pluginCards.save')}
          </Button>
        </div>
      </div>
    </section>
  )
}
