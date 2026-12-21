import { redirect } from 'next/navigation'

import { ReporterAuthorizeCard } from '@/components/admin/reporter-authorize-card'
import { REPORTER_OAUTH_AUTHORIZE_PATH } from '@/constants/reporter-oauth'
import { getSession } from '@/lib/auth'
import { getReporterOauthRequestView } from '@/lib/reporter-oauth'
import type { PageSearchParams } from '@/types/next'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function ReporterAuthorizePage({ searchParams }: { searchParams?: PageSearchParams }) {
  const params = (await searchParams) ?? {}
  const codeParam = Array.isArray(params.code) ? params.code[0] : params.code
  const code = String(codeParam ?? '').trim()
  if (!(await getSession())) {
    const next = code ? `${REPORTER_OAUTH_AUTHORIZE_PATH}?code=${encodeURIComponent(code)}` : REPORTER_OAUTH_AUTHORIZE_PATH
    redirect(`/admin/login?next=${encodeURIComponent(next)}`)
  }
  const view = code ? await getReporterOauthRequestView(code) : null
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <ReporterAuthorizeCard code={code} initial={view} />
    </div>
  )
}
