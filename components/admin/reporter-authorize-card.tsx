'use client'

import { MonitorSmartphone } from 'lucide-react'
import { useT } from 'next-i18next/client'
import { useState } from 'react'

import { HelpTip } from '@/components/admin/help-tip'
import { Button } from '@/components/ui/button'
import type { ReporterOauthRequestView } from '@/types/reporter-oauth'

type Decision = 'approve' | 'deny'

/** Lets a signed-in admin approve or deny a reporter's connection request. */
export function ReporterAuthorizeCard({ code, initial }: { code: string; initial: ReporterOauthRequestView | null }) {
  const { t } = useT('admin')
  const [view, setView] = useState(initial)
  const [pending, setPending] = useState<Decision | null>(null)
  const [error, setError] = useState('')

  const decide = async (decision: Decision) => {
    setPending(decision)
    setError('')
    const response = await fetch('/api/admin/reporter-oauth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, decision }),
    })
    const json = await response.json()
    setPending(null)
    if (!response.ok) {
      setError(json?.error || t('reporterAuthorize.failed'))
      return
    }
    setView(json.data)
  }

  const state = view?.state ?? 'invalid'
  const rows = view
    ? [
        [t('reporterAuthorize.deviceName'), view.deviceName],
        [t('reporterAuthorize.deviceType'), t(`reporterAuthorize.deviceTypes.${view.deviceType ?? 'unknown'}`)],
        [t('reporterAuthorize.deviceKey'), view.generatedHashKey],
        [t('reporterAuthorize.client'), view.clientName || t('reporterAuthorize.deviceTypes.unknown')],
      ]
    : []

  return (
    <div className="surface-panel w-full max-w-md space-y-5 p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MonitorSmartphone className="size-5" />
        </span>
        <h1 className="flex items-center gap-1.5 text-lg font-semibold text-foreground">
          {t('reporterAuthorize.title')}
          <HelpTip>{t('reporterAuthorize.help')}</HelpTip>
        </h1>
      </div>

      {view ? (
        <>
          <div className="surface-group space-y-1 p-4 text-center">
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              {t('reporterAuthorize.codeLabel')}
              <HelpTip>{t('reporterAuthorize.codeHint')}</HelpTip>
            </p>
            <p className="font-mono text-2xl font-semibold tracking-[0.2em] text-foreground">{view.userCode}</p>
          </div>
          <dl className="space-y-2 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 truncate text-right font-medium text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : null}

      {state === 'pending' ? (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending !== null} onClick={() => void decide('deny')}>
            {pending === 'deny' ? t('reporterAuthorize.denying') : t('reporterAuthorize.deny')}
          </Button>
          <Button type="button" disabled={pending !== null} onClick={() => void decide('approve')}>
            {pending === 'approve' ? t('reporterAuthorize.approving') : t('reporterAuthorize.approve')}
          </Button>
        </div>
      ) : (
        <p className="surface-group px-4 py-3 text-sm text-foreground">{t(`reporterAuthorize.states.${state}`)}</p>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
