/** `metadata.aiAgent`, written by the reporter's official AI agent status plugin. */
export interface AiAgentStatus {
  character: string
  mood: string
  activeSources: string[]
  /** `null` when the reporter hides token counts (usage tier only). */
  todayTokens: number | null
  todayTurns: number
}

export const AI_AGENT_METADATA_KEY = 'aiAgent' as const

/** Display names for `activeSources`; product names are not translated. */
export const AI_AGENT_SOURCE_NAMES: Record<string, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  trae: 'Trae',
  whale: 'Whale',
  magpie: 'Magpie',
  gemini: 'Gemini',
  kimi: 'Kimi',
}

export function readAiAgentStatus(metadata: unknown): AiAgentStatus | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const raw = (metadata as Record<string, unknown>)[AI_AGENT_METADATA_KEY]
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (typeof value.character !== 'string' || typeof value.mood !== 'string') return null
  return {
    character: value.character,
    mood: value.mood,
    activeSources: Array.isArray(value.activeSources)
      ? value.activeSources.filter((source): source is string => typeof source === 'string')
      : [],
    todayTokens: typeof value.todayTokens === 'number' ? value.todayTokens : null,
    todayTurns: typeof value.todayTurns === 'number' ? value.todayTurns : 0,
  }
}
