import { desc } from 'drizzle-orm'
import { redirect } from 'next/navigation'

import { ActivityFeedProvider } from '@/components/activity-feed-provider'
import { ContentReadingPanel } from '@/components/content-reading-panel'
import { CurrentStatus } from '@/components/current-status'
import { HomeScrollbarHider } from '@/components/home-scrollbar-hider'
import { InspirationHomeSection } from '@/components/inspiration-home-section'
import { LayoutFooterPortal } from '@/components/layout-footer-portal'
import { PublicPageShell } from '@/components/public-page-shell'
import { ScheduleHomeInClassBanner } from '@/components/schedule-home-in-class-banner'
import { SiteLockForm } from '@/components/site-lock-form'
import { SiteReveal } from '@/components/site-reveal'
import { SpeculationRules } from '@/components/speculation-rules'
import { UserProfile, UserProfileNoteSection } from '@/components/user-profile'
import {
  HOME_AVATAR_IMAGE_OPTIONS,
  INSPIRATION_LIST_IMAGE_OPTIONS,
} from '@/constants/public-images'
import {
  SITE_CONFIG_SCHEDULE_HOME_AFTER_CLASSES_LABEL_DEFAULT,
  SITE_CONFIG_SCHEDULE_HOME_AFTER_CLASSES_LABEL_MAX_LEN,
} from '@/constants/site-config'
import { getActivityFeedData } from '@/lib/activity-feed'
import { normalizeActivityUpdateMode } from '@/lib/activity-update-mode'
import { resolveAvatarUrl } from '@/lib/avatar-url'
import { db } from '@/lib/db'
import { inspirationEntries } from '@/lib/drizzle-schema'
import {
  normalizeHitokotoCategories,
  normalizeHitokotoEncode,
} from '@/lib/hitokoto'
import { inspirationEntryImageUrl } from '@/lib/inspiration-inline-images'
import { buildPluginCardCss, listPluginCards } from '@/lib/plugin-cards'
import { preparePublicPageShell } from '@/lib/public-page-shell'
import {
  parseScheduleCoursesJson,
  resolveSchedulePeriodTemplate,
  type ScheduleCourse,
} from '@/lib/schedule-courses'
import { coerceDbTimestampToIsoUtc, normalizeTimezone } from '@/lib/timezone'
import {
  normalizeTodayStatusBusy,
  normalizeTodayStatusEmoji,
  normalizeTodayStatusExpiresAt,
  normalizeTodayStatusText,
} from '@/lib/today-status'
import packageJson from '@/package.json'

// Force dynamic rendering so each request gets fresh data.
export const dynamic = 'force-dynamic'

const HOME_INSPIRATION_LIMIT = 3
const HOME_SPECULATION_RULES_JSON = JSON.stringify({
  prerender: [
    {
      where: { href_matches: '/inspiration*' },
      eagerness: 'moderate',
    },
  ],
})

export default async function Home() {
  const result = await preparePublicPageShell()
  if (result.kind === 'redirect-setup') redirect('/admin/setup')
  if (result.kind === 'locked') {
    return (
      <SiteLockForm
        hcaptchaEnabled={result.hcaptcha.enabled}
        hcaptchaSiteKey={result.hcaptcha.siteKey}
      />
    )
  }

  const { config } = result.shell
  const userName = config.userName
  const userBio = config.userBio
  const avatarUrl = config.avatarUrl
  const avatarSrc = resolveAvatarUrl(
    avatarUrl,
    config.avatarFetchByServerEnabled === true,
    'public',
    HOME_AVATAR_IMAGE_OPTIONS,
  )
  const cfg = config as Record<string, unknown>
  const todayStatusEmoji = normalizeTodayStatusEmoji(cfg.todayStatusEmoji)
  const todayStatusText = normalizeTodayStatusText(cfg.todayStatusText)
  const todayStatusExpiresAt = normalizeTodayStatusExpiresAt(cfg.todayStatusExpiresAt)
  const todayStatusBusy = normalizeTodayStatusBusy(cfg.todayStatusBusy)
  const userNote = config.userNote
  const currentlyText = config.currentlyText
  const earlierText = config.earlierText
  const adminText = String(config.adminText ?? '').trim() || 'admin'

  const [activityInitialFeed, inspirationRows] = await Promise.all([
    getActivityFeedData(undefined, { forPublicFeed: true }),
    db
      .select({
        id: inspirationEntries.id,
        title: inspirationEntries.title,
        content: inspirationEntries.content,
        contentLexical: inspirationEntries.contentLexical,
        imageDataUrl: inspirationEntries.imageDataUrl,
        statusSnapshot: inspirationEntries.statusSnapshot,
        createdAt: inspirationEntries.createdAt,
      })
      .from(inspirationEntries)
      .orderBy(desc(inspirationEntries.createdAt))
      .limit(HOME_INSPIRATION_LIMIT + 1),
  ])
  const hasMoreInspiration = inspirationRows.length > HOME_INSPIRATION_LIMIT
  const inspirationDisplayRows = hasMoreInspiration
    ? inspirationRows.slice(0, HOME_INSPIRATION_LIMIT)
    : inspirationRows

  const displayTimezoneForEntries = normalizeTimezone(cfg.displayTimezone)
  const inspirationHomeEntries = inspirationDisplayRows.map(
    (row: (typeof inspirationRows)[number]) => ({
      ...row,
      imageDataUrl: row.imageDataUrl ? inspirationEntryImageUrl(row.id, INSPIRATION_LIST_IMAGE_OPTIONS) : null,
      imageUrl: row.imageDataUrl ? inspirationEntryImageUrl(row.id, INSPIRATION_LIST_IMAGE_OPTIONS) : null,
      createdAt: coerceDbTimestampToIsoUtc(row.createdAt),
      displayTimezone: displayTimezoneForEntries,
    }),
  )

  const scheduleInClassOnHome = Boolean(config.scheduleInClassOnHome)
  const scheduleHomeShowLocation = Boolean(config.scheduleHomeShowLocation)
  const scheduleHomeShowTeacher = Boolean(config.scheduleHomeShowTeacher)
  const scheduleHomeShowNextUpcoming = Boolean(config.scheduleHomeShowNextUpcoming)
  const scheduleHomeAfterClassesLabelRaw = String(cfg.scheduleHomeAfterClassesLabel ?? '').trim()
  const scheduleHomeAfterClassesLabel =
    scheduleHomeAfterClassesLabelRaw.slice(0, SITE_CONFIG_SCHEDULE_HOME_AFTER_CLASSES_LABEL_MAX_LEN) ||
    SITE_CONFIG_SCHEDULE_HOME_AFTER_CLASSES_LABEL_DEFAULT
  const schedulePeriodTemplate = resolveSchedulePeriodTemplate(cfg.schedulePeriodTemplate ?? null)

  let scheduleCoursesForHome: ScheduleCourse[] = []
  if (scheduleInClassOnHome) {
    const parsed = parseScheduleCoursesJson(config.scheduleCourses ?? null)
    if (parsed.ok) {
      scheduleCoursesForHome = parsed.data
    }
  }
  const showScheduleHomeColumn = scheduleInClassOnHome && scheduleCoursesForHome.length > 0

  const hideActivityMedia = Boolean(cfg.hideActivityMedia)
  const mediaDisplayShowSource = cfg.mediaDisplayShowSource === true
  const mediaDisplayShowCover = cfg.mediaDisplayShowCover === true
  const mediaDisplayShowNcmLink = cfg.mediaDisplayShowNcmLink === true
  const hideInspirationOnHome = cfg.hideInspirationOnHome === true
  const disableFrontendDeviceAnimation = cfg.disableFrontendDeviceAnimation === true
  const noteHitokotoEnabled = Boolean(cfg.userNoteHitokotoEnabled)
  const noteTypewriterEnabled = Boolean(cfg.userNoteTypewriterEnabled)
  const noteSignatureFontEnabled = Boolean(cfg.userNoteSignatureFontEnabled)
  const noteSignatureFontFamily =
    typeof cfg.userNoteSignatureFontFamily === 'string'
      ? cfg.userNoteSignatureFontFamily.trim()
      : ''
  const noteHitokotoCategories = normalizeHitokotoCategories(cfg.userNoteHitokotoCategories)
  const noteHitokotoEncode = normalizeHitokotoEncode(cfg.userNoteHitokotoEncode)
  const noteHitokotoFallbackToNote = Boolean(cfg.userNoteHitokotoFallbackToNote)
  const activityUpdateMode = normalizeActivityUpdateMode(cfg.activityUpdateMode)
  const pluginCardCss = buildPluginCardCss(await listPluginCards())

  return (
    <>
      {pluginCardCss ? <style id="plugin-card-css" dangerouslySetInnerHTML={{ __html: pluginCardCss }} /> : null}
      {avatarSrc ? (
        <link
          rel="preload"
          as="image"
          href={avatarSrc}
          fetchPriority="high"
        />
      ) : null}
      <SpeculationRules
        id="home-speculation-rules"
        // Hover-triggered prerender for inspiration links — most home visitors
        // click into /inspiration or an entry, so warming them up shaves a full
        // navigation off the next click.
        rulesJson={HOME_SPECULATION_RULES_JSON}
      />
      <HomeScrollbarHider />
      <PublicPageShell
        scope="home"
        shell={result.shell}
        appVersion={packageJson.version}
      >
        <main className="min-h-screen relative">
          <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-16 pb-40">
            <div data-global-mouse-tilt-target className="[transform-style:preserve-3d]">
              <ContentReadingPanel className="home-frost-shell p-5 sm:p-6">
                {/* Profile + current: one activity feed subscription (polling/SSE) for both */}
                <ActivityFeedProvider initialFeed={activityInitialFeed} mode={activityUpdateMode}>
                  <div className="flex flex-col gap-4">
                    <SiteReveal delay={0.04} className="relative z-10">
                      <div
                        className={
                          showScheduleHomeColumn
                            ? 'flex flex-col gap-3 sm:flex-row sm:flex-nowrap sm:items-start sm:gap-4'
                            : 'flex flex-col gap-4'
                        }
                      >
                        <div
                          className={
                            showScheduleHomeColumn
                              ? 'min-w-0 w-full sm:flex-1 sm:basis-0'
                              : 'min-w-0 w-full'
                          }
                        >
                          <UserProfile
                            name={userName}
                            bio={userBio}
                            avatarUrl={avatarSrc}
                            profileOnlineAccentColor={config.profileOnlineAccentColor ?? null}
                            profileOnlinePulseEnabled={config.profileOnlinePulseEnabled ?? null}
                            todayStatusEmoji={todayStatusEmoji}
                            todayStatusText={todayStatusText}
                            todayStatusExpiresAt={todayStatusExpiresAt}
                            todayStatusBusy={todayStatusBusy}
                          />
                        </div>
                        {showScheduleHomeColumn ? (
                          <ScheduleHomeInClassBanner
                            courses={scheduleCoursesForHome}
                            showLocation={scheduleHomeShowLocation}
                            showTeacher={scheduleHomeShowTeacher}
                            periodTemplate={schedulePeriodTemplate}
                            showNextUpcoming={scheduleHomeShowNextUpcoming}
                            afterClassesLabel={scheduleHomeAfterClassesLabel}
                            className="w-full sm:w-1/3 sm:min-w-0 sm:shrink-0 sm:basis-1/3"
                          />
                        ) : null}
                      </div>
                    </SiteReveal>

                    <SiteReveal delay={0.08}>
                      <UserProfileNoteSection
                        note={userNote}
                        avatarUrl={avatarSrc}
                        noteHitokotoEnabled={noteHitokotoEnabled}
                        noteTypewriterEnabled={noteTypewriterEnabled}
                        noteSignatureFontEnabled={noteSignatureFontEnabled}
                        noteSignatureFontFamily={noteSignatureFontFamily}
                        noteHitokotoCategories={noteHitokotoCategories}
                        noteHitokotoEncode={noteHitokotoEncode}
                        noteHitokotoFallbackToNote={noteHitokotoFallbackToNote}
                      />
                    </SiteReveal>

                    <SiteReveal delay={0.12}>
                      <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent" />
                    </SiteReveal>

                    <SiteReveal delay={0.16}>
                      <section>
                        <h2 className="text-sm font-semibold text-foreground tracking-tight mb-4">
                          {currentlyText}
                        </h2>
                        <div className="space-y-3">
                          <CurrentStatus
                            hideActivityMedia={hideActivityMedia}
                            showMediaSource={mediaDisplayShowSource}
                            showMediaCover={mediaDisplayShowCover}
                            showMediaNcmLink={mediaDisplayShowNcmLink}
                            disableAnimation={disableFrontendDeviceAnimation}
                          />
                        </div>
                      </section>
                    </SiteReveal>
                  </div>
                </ActivityFeedProvider>

                {hideInspirationOnHome ? null : (
                  <SiteReveal delay={0.2}>
                    <section className="mt-8">
                      <h2 className="text-sm font-semibold text-foreground tracking-tight mb-6">
                        {earlierText}
                      </h2>
                      <InspirationHomeSection
                        entries={inspirationHomeEntries}
                        showArchiveLink={hasMoreInspiration}
                      />
                    </section>
                  </SiteReveal>
                )}
              </ContentReadingPanel>
            </div>
          </div>
        </main>

        <LayoutFooterPortal adminText={adminText} userName={userName} />
      </PublicPageShell>
    </>
  )
}
