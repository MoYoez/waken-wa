import { type NextRequest, NextResponse } from 'next/server'

import {
  ADMIN_LANGUAGE_COOKIE_NAME,
  getAdminLanguageFromCookie,
  getLanguageFromAcceptLanguage,
  getLanguageFromAcceptLanguageOrNull,
  getLanguageFromQueryParam,
  getLocaleLanguageFromCookie,
  I18N_LANGUAGE_HEADER_NAME,
  LEGACY_ADMIN_LANGUAGE_COOKIE_NAME,
  NEXT_LOCALE_COOKIE_NAME,
  PUBLIC_LANGUAGE_QUERY_PARAM_NAME,
  shouldUseAdminLanguage,
} from '@/lib/i18n/request-locale'
import { isRateLimited } from '@/lib/rate-limit'

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_AUTH = 10

const RATE_LIMITED_PATHS = new Set([
  '/api/auth/login',
  '/api/site/unlock',
  '/api/admin/change-password',
  '/api/reporter/oauth/authorize',
])

const ADMIN_API_PREFIX = '/api/admin/'
const ADMIN_SETUP_PREFIX = '/api/admin/setup'
const HCAPTCHA_CSP_SOURCES = ['https://hcaptcha.com', 'https://*.hcaptcha.com']
const SCALAR_SCRIPT_CSP_SOURCES = ['https://cdn.jsdelivr.net']
const FONT_STYLE_CSP_SOURCES = ['https://fonts.googleapis.com', 'https://fonts.loli.net']
const FONT_FILE_CSP_SOURCES = [
  'https://fonts.gstatic.com',
  'https://gstatic.loli.net',
  'https://fonts.scalar.com',
]

/**
 * Public LCP-critical assets advertised so CDNs (Cloudflare/Fastly/Akamai) can
 * synthesize a 103 Early Hints from the 200's Link header. Browsers that don't
 * understand it simply ignore the header — there's no negative side.
 */
const PUBLIC_PAGE_PRELOAD_LINK = [
  '</api/avatar?w=96&q=70&format=webp>; rel=preload; as=image; fetchpriority=high',
  '<https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@300;400;500&family=Satisfy&family=Ubuntu:wght@300;400;500;700&display=swap>; rel=preload; as=style; crossorigin',
  '<https://fonts.loli.net>; rel=preconnect',
  '<https://gstatic.loli.net>; rel=preconnect; crossorigin',
].join(', ')

const PUBLIC_PAGE_PATHS = new Set(['/', '/inspiration'])

function isPublicPagePath(pathname: string): boolean {
  if (PUBLIC_PAGE_PATHS.has(pathname)) return true
  return pathname.startsWith('/inspiration/')
}

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

function addSecurityHeaders(response: NextResponse, pathname?: string): NextResponse {
  const scalarScriptSources = pathname === '/api-reference' ? SCALAR_SCRIPT_CSP_SOURCES : []
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    process.env.NODE_ENV !== 'production' ? "'unsafe-eval'" : null,
    ...HCAPTCHA_CSP_SOURCES,
    ...scalarScriptSources,
    // Cloudflare Web Analytics injects its beacon script from this origin.
    process.env.NODE_ENV === 'production'
      ? 'https://static.cloudflareinsights.com'
      : null,
  ]
    .filter(Boolean)
    .join(' ')

  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `frame-src 'self' ${HCAPTCHA_CSP_SOURCES.join(' ')}`,
    "img-src 'self' data: blob: https:",
    `font-src 'self' data: ${FONT_FILE_CSP_SOURCES.join(' ')}`,
    `style-src 'self' 'unsafe-inline' ${HCAPTCHA_CSP_SOURCES.join(' ')} ${FONT_STYLE_CSP_SOURCES.join(' ')}`,
    `script-src ${scriptSrc}`,
    "connect-src 'self' https: wss: ws:",
  ]
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Content-Security-Policy', cspDirectives.join('; '))
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()',
  )
  if (pathname && isPublicPagePath(pathname)) {
    response.headers.set('Link', PUBLIC_PAGE_PRELOAD_LINK)
  }
  if (process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    )
  }
  return response
}

function resolveRequestLanguage(request: NextRequest): string {
  const { pathname } = request.nextUrl
  if (shouldUseAdminLanguage(pathname)) {
    const fromAdminCookie = getAdminLanguageFromCookie(
      request.cookies.get(ADMIN_LANGUAGE_COOKIE_NAME)?.value,
      request.cookies.get(LEGACY_ADMIN_LANGUAGE_COOKIE_NAME)?.value,
    )
    if (fromAdminCookie) return fromAdminCookie
  }

  const fromQuery = getLanguageFromQueryParam(
    request.nextUrl.searchParams.get(PUBLIC_LANGUAGE_QUERY_PARAM_NAME),
  )
  if (fromQuery) return fromQuery

  const referer = request.headers.get('referer')
  if (referer) {
    try {
      const refererUrl = new URL(referer)
      const fromRefererQuery = getLanguageFromQueryParam(
        refererUrl.searchParams.get(PUBLIC_LANGUAGE_QUERY_PARAM_NAME),
      )
      if (fromRefererQuery) return fromRefererQuery
    } catch {
      // Ignore malformed referer headers.
    }
  }

  const fromAcceptLanguage = getLanguageFromAcceptLanguageOrNull(
    request.headers.get('accept-language'),
  )
  if (fromAcceptLanguage) return fromAcceptLanguage

  const fromNextLocale = getLocaleLanguageFromCookie(
    request.cookies.get(NEXT_LOCALE_COOKIE_NAME)?.value,
  )
  if (fromNextLocale) return fromNextLocale

  return getLanguageFromAcceptLanguage(request.headers.get('accept-language'))
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (RATE_LIMITED_PATHS.has(pathname) && request.method === 'POST') {
    const ip = getClientIp(request)
    if (
      await isRateLimited(`rl:${pathname}:${ip}`, RATE_LIMIT_MAX_AUTH, RATE_LIMIT_WINDOW_MS)
    ) {
      return addSecurityHeaders(
        NextResponse.json(
          { success: false, error: '🤔 looks like service was in the trouble, :( ' },
          { status: 429 },
        ),
        pathname,
      )
    }
  }

  // Defense-in-depth: reject admin API calls that lack a session cookie.
  // The actual JWT verification still happens inside each route handler.
  if (
    pathname.startsWith(ADMIN_API_PREFIX) &&
    !pathname.startsWith(ADMIN_SETUP_PREFIX)
  ) {
    const sessionCookie = request.cookies.get('session')
    if (!sessionCookie?.value) {
      return addSecurityHeaders(
        NextResponse.json(
          { success: false, error: '😕 Ticket! Please!' },
          { status: 401 },
        ),
        pathname,
      )
    }
  }

  const headers = new Headers(request.headers)
  headers.set(I18N_LANGUAGE_HEADER_NAME, resolveRequestLanguage(request))

  const response = NextResponse.next({
    request: {
      headers,
    },
  })

  if (!shouldUseAdminLanguage(pathname)) {
    const publicLanguage = getLanguageFromQueryParam(
      request.nextUrl.searchParams.get(PUBLIC_LANGUAGE_QUERY_PARAM_NAME),
    )
    if (publicLanguage) {
      response.cookies.set(NEXT_LOCALE_COOKIE_NAME, publicLanguage, {
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      })
    }
  }

  return addSecurityHeaders(response, pathname)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
}
