'use client'

import Image from 'next/image'
import { useT } from 'next-i18next/client'
import { type CSSProperties, useState } from 'react'

import { useSharedActivityFeed } from '@/components/activity-feed-provider'
import {
  normalizeProfileOnlineAccentColor,
  PROFILE_ONLINE_ACCENT_VAR,
} from '@/lib/profile-online-accent-color'
import { isTodayStatusActive } from '@/lib/today-status'
import { cn } from '@/lib/utils'

export { UserProfileNoteSection } from '@/components/user-profile/note-section'
export type { UserProfileNoteSectionProps } from '@/types/components'

const TODAY_STATUS_TEXT_FONT_FAMILY =
  '"Noto Sans SC", var(--font-sans-default), sans-serif'

interface UserProfileProps {
  name?: string
  bio?: string
  avatarUrl?: string
  /** When set (#RRGGBB), overrides theme --online for avatar ring and status dot */
  profileOnlineAccentColor?: string | null
  /** When false, no animate-pulse on the online dot (null/undefined = enable pulse) */
  profileOnlinePulseEnabled?: boolean | null
  todayStatusEmoji?: string
  todayStatusText?: string
  todayStatusExpiresAt?: string
  todayStatusBusy?: boolean
}

export function UserProfile({
  name,
  bio,
  avatarUrl = '/avatar.jpg',
  profileOnlineAccentColor = null,
  profileOnlinePulseEnabled = null,
  todayStatusEmoji = '',
  todayStatusText = '',
  todayStatusExpiresAt = '',
  todayStatusBusy = false,
}: UserProfileProps) {
  const { t } = useT('common')
  const { feed } = useSharedActivityFeed()
  const [todayStatusOpen, setTodayStatusOpen] = useState(false)
  const isOnline = Boolean(feed?.activeStatuses?.length)
  const onlineHex = normalizeProfileOnlineAccentColor(profileOnlineAccentColor ?? '')
  const onlinePulse = profileOnlinePulseEnabled !== false
  const hasTodayStatus = isTodayStatusActive({
    todayStatusEmoji,
    todayStatusExpiresAt,
  })
  const todayStatusLabel = todayStatusText.trim()
  const accentVarStyle: CSSProperties | undefined =
    onlineHex != null
      ? ({ [PROFILE_ONLINE_ACCENT_VAR]: onlineHex } as CSSProperties)
      : undefined
  const resolvedName = name?.trim() || t('site.profile.defaultName')
  const resolvedBio = bio?.trim() || t('site.profile.defaultBio')
  return (
    <div className="w-full min-w-0">
      <div className={cn('flex items-center gap-4', hasTodayStatus && 'pb-3')}>
        {/* Avatar with online indicator / today-status badge */}
        <div
          className="group/avatar relative flex-shrink-0"
          style={accentVarStyle}
          aria-label={isOnline ? t('site.online') : t('site.offline')}
        >
          <div
            className={cn(
              'relative w-[4.5rem] h-[4.5rem] rounded-full overflow-hidden border-2 ring-2 ring-background [backface-visibility:hidden] [transform:translateZ(0)]',
              !isOnline && 'border-destructive/50',
              isOnline && !onlineHex && 'border-online/60',
              // Same pattern as offline ring: semantic color at 50% on the border
              isOnline &&
                onlineHex &&
                'border-solid border-[color:color-mix(in_srgb,var(--ProfileOnlineAccent)_50%,transparent)]',
            )}
          >
            <Image
              src={avatarUrl}
              alt={resolvedName}
              width={128}
              height={128}
              sizes="72px"
              priority
              fetchPriority="high"
              className="h-full w-full object-cover"
              quality={70}
            />
          </div>
          {hasTodayStatus ? (
            // GitHub-style status: emoji sits on the avatar's bottom-right and text slides out on hover,
            // focus, or tap while pb-3 reserves space so the pill never clips or overlaps the bio.
            <button
              type="button"
              onClick={() => setTodayStatusOpen((open) => !open)}
              onBlur={() => setTodayStatusOpen(false)}
              data-open={todayStatusOpen || undefined}
              className={cn(
                'group/status absolute top-[calc(100%-0.75rem)] left-[calc(100%-1.375rem)] z-20 flex h-[1.375rem] w-max items-center rounded-full border border-border bg-card text-card-foreground shadow-md',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                todayStatusBusy && 'ring-2 ring-amber-300/70',
              )}
              title={todayStatusLabel || t('site.profile.todayStatusLabel')}
              aria-label={t('site.profile.todayStatusLabel')}
              aria-expanded={todayStatusLabel ? todayStatusOpen : undefined}
            >
              <span className="font-emoji flex size-5 shrink-0 items-center justify-center text-[11px] leading-none">
                {todayStatusEmoji}
              </span>
              {todayStatusLabel ? (
                <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-200 ease-out group-hover/avatar:grid-cols-[1fr] group-focus-visible/status:grid-cols-[1fr] group-data-[open]/status:grid-cols-[1fr] motion-reduce:transition-none">
                  <span className="overflow-hidden">
                    <span
                      className="block max-w-56 truncate pl-0.5 pr-2 text-[11px] font-medium leading-5"
                      style={{ fontFamily: TODAY_STATUS_TEXT_FONT_FAMILY }}
                    >
                      {todayStatusLabel}
                    </span>
                  </span>
                </span>
              ) : null}
              {todayStatusBusy ? (
                <span className="sr-only">{t('site.profile.todayStatusBusy')}</span>
              ) : null}
            </button>
          ) : (
            <div
              className={cn(
                'absolute bottom-0 right-0 z-10 w-4 h-4 rounded-full border-[3px] border-background shadow-sm',
                isOnline && !onlineHex && 'bg-online',
                isOnline && !onlineHex && onlinePulse && 'animate-pulse',
                !isOnline && 'bg-destructive',
                isOnline && onlineHex && 'bg-[var(--ProfileOnlineAccent)]',
                isOnline && onlineHex && onlinePulse && 'animate-pulse',
              )}
              title={isOnline ? t('site.online') : t('site.offline')}
            />
          )}
        </div>

        {/* Name & Bio */}
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold text-foreground leading-snug">
            {resolvedName}
          </h1>
          <p className="text-sm text-muted-foreground font-light mt-0.5">
            {resolvedBio}
          </p>
        </div>
      </div>
    </div>
  )
}
