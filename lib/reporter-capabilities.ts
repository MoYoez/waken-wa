import { ACTIVITY_METADATA_MAX_JSON_LENGTH, ACTIVITY_METADATA_MAX_KEYS } from '@/constants/activity-api'
import {
  PLUGIN_DISPLAY_DETAIL_MAX_LENGTH,
  PLUGIN_DISPLAY_ICONS,
  PLUGIN_DISPLAY_MAX_ROWS,
  PLUGIN_DISPLAY_TEXT_MAX_LENGTH,
  PLUGIN_METADATA_NAMESPACE,
} from '@/constants/plugin-cards'

/** What this server understands; returned by /api/activity/verify so the reporter can adapt. */
export function buildReporterCapabilities() {
  return {
    version: 1,
    metadata: { maxKeys: ACTIVITY_METADATA_MAX_KEYS, maxJsonLength: ACTIVITY_METADATA_MAX_JSON_LENGTH },
    pluginNamespace: PLUGIN_METADATA_NAMESPACE,
    pluginDisplay: {
      maxRows: PLUGIN_DISPLAY_MAX_ROWS,
      maxTextLength: PLUGIN_DISPLAY_TEXT_MAX_LENGTH,
      maxDetailLength: PLUGIN_DISPLAY_DETAIL_MAX_LENGTH,
      icons: [...PLUGIN_DISPLAY_ICONS],
      css: true,
    },
    reporterOauth: true,
  }
}
