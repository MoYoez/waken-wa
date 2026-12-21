/** Reporter plugins write under metadata.plugins.<pluginId>; `display` is what visitors may see. */
export const PLUGIN_METADATA_NAMESPACE = 'plugins'
export const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/
export const PLUGIN_CARD_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/
export const PLUGIN_CARD_DEFAULT_NAME = 'default'
export const PLUGIN_DISPLAY_MAX_ROWS = 3
export const PLUGIN_DISPLAY_TEXT_MAX_LENGTH = 60
export const PLUGIN_DISPLAY_DETAIL_MAX_LENGTH = 120
export const PLUGIN_CARD_CSS_MAX_LENGTH = 8000
export const PLUGIN_CARD_STYLES_MAX = 12
export const PLUGIN_CARD_STYLE_NAME_MAX_LENGTH = 48
export const PLUGIN_CARD_STYLE_DEVICE_MAX = 100
export const PLUGIN_CARD_PUBLIC_FIELDS_MAX = 20
export const PLUGIN_CARD_DEFAULT_PRIORITY = 100
export const PLUGIN_CARD_PRIORITY_MIN = 0
export const PLUGIN_CARD_PRIORITY_MAX = 999
export const PLUGIN_CARD_CACHE_TTL_MS = 30_000
/** The reporter's AI agent plugin; once its card is registered it replaces the built-in AI agent row. */
export const AI_AGENT_PLUGIN_ID = 'ai-agent-status'

/** Lucide icons a display row may name; anything else renders without an icon. */
export const PLUGIN_DISPLAY_ICONS = [
  'activity', 'bot', 'book-open', 'brain', 'calendar', 'camera', 'clock', 'cloud', 'code', 'coffee',
  'cpu', 'flame', 'gamepad-2', 'gift', 'globe', 'headphones', 'heart', 'house', 'laptop', 'leaf',
  'lightbulb', 'link', 'map-pin', 'message-circle', 'mic', 'monitor', 'moon', 'music', 'palette',
  'pen-line', 'phone', 'plane', 'radio', 'rocket', 'smartphone', 'sparkles', 'star', 'sun',
  'terminal', 'timer', 'trophy', 'tv', 'video', 'zap',
] as const
