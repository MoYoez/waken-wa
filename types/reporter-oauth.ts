import type { REPORTER_OAUTH_DEVICE_TYPES } from '@/constants/reporter-oauth'

export type ReporterOauthDeviceType = (typeof REPORTER_OAUTH_DEVICE_TYPES)[number]

export type ReporterOauthRequestInput = {
  deviceName: string
  generatedHashKey: string
  deviceType: ReporterOauthDeviceType | null
  clientName: string | null
}

export type ReporterOauthRequestState = 'pending' | 'approved' | 'denied' | 'expired' | 'exchanged'

/** What the approval page shows; the secret request code never leaves the reporter. */
export type ReporterOauthRequestView = {
  userCode: string
  deviceName: string
  deviceType: ReporterOauthDeviceType | null
  generatedHashKey: string
  clientName: string | null
  expiresAt: string
  state: ReporterOauthRequestState
}

export type ReporterOauthExchangeResult =
  | { status: 'pending' | 'denied' | 'expired' | 'exchanged' | 'invalid' }
  | { status: 'approved'; apiKey: string; deviceId: number; deviceName: string; generatedHashKey: string }
