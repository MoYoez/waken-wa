/** Browser authorization for waken-wa-reporter: the reporter asks, an admin approves, the reporter exchanges. */
export const REPORTER_OAUTH_REQUEST_TTL_MS = 10 * 60 * 1000
export const REPORTER_OAUTH_POLL_INTERVAL_SEC = 3
export const REPORTER_OAUTH_NAME_MAX_LENGTH = 64
export const REPORTER_OAUTH_USER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const REPORTER_OAUTH_USER_CODE_LENGTH = 8
export const REPORTER_OAUTH_DEVICE_TYPES = ['desktop', 'mobile', 'tablet'] as const
export const REPORTER_OAUTH_AUTHORIZE_PATH = '/admin/reporter-authorize'
