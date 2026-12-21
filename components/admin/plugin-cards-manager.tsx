'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Puzzle } from 'lucide-react'
import { useT } from 'next-i18next/client'
import { useState } from 'react'
import { toast } from 'sonner'

import { HelpTip } from '@/components/admin/help-tip'
import { CurrentStatusPluginCards } from '@/components/current-status-plugin-cards'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { scopePluginCardCss } from '@/lib/plugin-card-display'
import { cn } from '@/lib/utils'
import type { DiscoveredPlugin, PluginCardRegistration } from '@/types/plugin-cards'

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
  const [displayEnabled, setDisplayEnabled] = useState(registration?.displayEnabled ?? false)
  const [publicFields, setPublicFields] = useState(registration?.publicFields ?? [])
  const [css, setCss] = useState(registration?.css ?? '')
  const fields = [...new Set([...(discovered?.fields ?? []), ...publicFields])].sort()
  const scopedCss = scopePluginCardCss(pluginId, css)
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })

  const save = useMutation({
    mutationFn: () =>
      requestJson('/api/admin/plugin-cards', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId, displayEnabled, publicFields, css }),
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
    <section className="surface-group space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="flex items-center gap-2 font-mono text-sm font-semibold text-foreground">
            {pluginId}
            {registration ? null : (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 font-sans text-[11px] font-medium text-primary">
                {t('pluginCards.new')}
              </span>
            )}
          </h3>
          <p className="text-xs text-muted-foreground">
            {discovered?.lastSeenAt
              ? t('pluginCards.lastSeen', { time: new Date(discovered.lastSeenAt).toLocaleString() })
              : t('pluginCards.notSeen')}
          </p>
        </div>
        <Label htmlFor={`plugin-card-${pluginId}`} className="flex cursor-pointer items-center gap-3 font-normal">
          <span className="flex items-center gap-1.5">
            {t('pluginCards.publicCard')}
            <HelpTip>{t('pluginCards.publicCardHelp')}</HelpTip>
          </span>
          <Switch id={`plugin-card-${pluginId}`} checked={displayEnabled} onCheckedChange={setDisplayEnabled} />
        </Label>
      </div>

      <div className="space-y-2">
        <Label className="flex items-center gap-1.5">
          {t('pluginCards.fields')}
          <HelpTip>{t('pluginCards.fieldsHelp')}</HelpTip>
        </Label>
        {fields.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {fields.map((field) => (
              <button
                key={field}
                type="button"
                aria-pressed={publicFields.includes(field)}
                onClick={() => toggleField(field)}
                className={cn(
                  'rounded-full px-2.5 py-1 font-mono text-xs transition-colors',
                  publicFields.includes(field) ? 'bg-primary/15 text-primary' : 'bg-background/70 text-muted-foreground hover:text-foreground',
                )}
              >
                {field}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t('pluginCards.noFields')}</p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`plugin-css-${pluginId}`} className="flex items-center gap-1.5">
            {t('pluginCards.css')}
            <HelpTip>{t('pluginCards.cssHelp')}</HelpTip>
          </Label>
          <Textarea
            id={`plugin-css-${pluginId}`}
            value={css}
            onChange={(event) => setCss(event.target.value)}
            placeholder={t('pluginCards.cssPlaceholder')}
            rows={6}
            className="font-mono text-xs placeholder:font-sans"
          />
          {css.trim() && !scopedCss ? <p className="text-xs text-destructive">{t('pluginCards.cssInvalid')}</p> : null}
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            {t('pluginCards.preview')}
            {discovered?.cards.length ? <HelpTip>{t('pluginCards.cards', { names: discovered.cards.join(', ') })}</HelpTip> : null}
          </Label>
          {discovered?.sample ? (
            <div className="rounded-lg bg-card p-3">
              {scopedCss ? <style dangerouslySetInnerHTML={{ __html: scopedCss }} /> : null}
              <CurrentStatusPluginCards cards={[{ pluginId, display: discovered.sample }]} />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('pluginCards.noPreview')}</p>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        {registration ? (
          <Button type="button" variant="outline" disabled={unregister.isPending} onClick={() => unregister.mutate()}>
            {t('pluginCards.unregister')}
          </Button>
        ) : null}
        <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('pluginCards.saving') : t('pluginCards.save')}
        </Button>
      </div>
    </section>
  )
}
