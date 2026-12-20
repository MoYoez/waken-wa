'use client'

import { Bot } from 'lucide-react'
import { useT } from 'next-i18next/client'

import { AI_AGENT_SOURCE_NAMES, type AiAgentStatus } from '@/lib/activity-ai-agent'

/** Usage summary from the reporter's AI agent status plugin. */
export function AiAgentRow({ status }: { status: AiAgentStatus }) {
  const { t, i18n } = useT('common')
  const tokens =
    status.todayTokens === null
      ? null
      : new Intl.NumberFormat(i18n.language, {
          notation: 'compact',
          maximumFractionDigits: 1,
        }).format(status.todayTokens)
  const sources = status.activeSources
    .map((source) => AI_AGENT_SOURCE_NAMES[source] ?? source)
    .join(' + ')
  const details = [
    tokens === null ? null : t('site.currentStatus.aiAgent.tokens', { value: tokens }),
    t('site.currentStatus.aiAgent.turns', { count: status.todayTurns }),
    sources || null,
  ].filter((part): part is string => Boolean(part))

  return (
    <div className="flex items-start gap-2 pt-3 border-t border-border">
      <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/55" aria-hidden />
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-foreground/80">
          {t(`site.currentStatus.aiAgent.characters.${status.character}`, {
            defaultValue: status.character,
          })}
          {' · '}
          {t(`site.currentStatus.aiAgent.moods.${status.mood}`, { defaultValue: status.mood })}
        </p>
        <p className="text-xs text-muted-foreground">{details.join(' · ')}</p>
      </div>
    </div>
  )
}
