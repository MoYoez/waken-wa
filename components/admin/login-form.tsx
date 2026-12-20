'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useT } from 'next-i18next/client'
import { useState } from 'react'

import { loginAdminWithCaptcha } from '@/components/admin/admin-query-mutations'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useHCaptcha } from '@/hooks/use-hcaptcha'

function safeNextPath(raw: string | null): string {
  if (!raw) return '/admin'
  try {
    const u = new URL(raw, 'http://local.invalid')
    const p = u.pathname
    if (p === '/admin') return `/admin${u.search}`
    if (p === '/admin/setup') return `/admin/setup${u.search}`
    if (p === '/admin/skills-authorize') return `/admin/skills-authorize${u.search}`
    return '/admin'
  } catch {
    return '/admin'
  }
}

interface LoginFormProps {
  hcaptchaEnabled?: boolean
  hcaptchaSiteKey?: string | null
}

export function LoginForm({ hcaptchaEnabled = false, hcaptchaSiteKey = null }: LoginFormProps) {
  const { t } = useT('auth')
  const router = useRouter()
  const searchParams = useSearchParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const {
    containerRef: captchaContainerRef,
    token: captchaToken,
    reset: resetCaptcha,
  } = useHCaptcha(hcaptchaSiteKey, hcaptchaEnabled)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (hcaptchaEnabled && !captchaToken) {
      setError(t('login.captchaRequired'))
      return
    }

    setLoading(true)

    try {
      await loginAdminWithCaptcha({
        username,
        password,
        hcaptchaToken: captchaToken || undefined,
        fallbackErrorMessage: t('login.failed'),
      })
      const next = safeNextPath(searchParams.get('next'))
      router.push(next)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.networkError'))
      resetCaptcha()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-xs space-y-3">
        <h1 className="mb-6 text-center text-lg font-medium text-foreground">{t('login.title')}</h1>

        <label htmlFor="username" className="sr-only">
          {t('login.usernameLabel')}
        </label>
        <Input
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={t('login.usernameLabel')}
          required
          autoComplete="username"
          className="h-10"
        />

        <label htmlFor="password" className="sr-only">
          {t('login.passwordLabel')}
        </label>
        <Input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('login.passwordLabel')}
          required
          autoComplete="current-password"
          className="h-10"
        />

        {hcaptchaEnabled && (
          <div className="flex justify-center">
            <div ref={captchaContainerRef} />
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Button type="submit" disabled={loading} className="h-10 w-full">
          {loading ? t('login.signingIn') : t('login.signIn')}
        </Button>
      </form>
    </div>
  )
}
