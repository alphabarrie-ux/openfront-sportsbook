import { NextResponse, type NextRequest } from 'next/server'
import { constantTimeEqual, PREVIEW_COOKIE, PREVIEW_COOKIE_MAX_AGE, previewPassword, previewToken, sessionSecret } from '@/features/lionbet/preview-lock'

// Team password form on /coming-soon posts here. A right password sets the preview cookie and opens the site.
export async function POST(request: NextRequest) {
  const password = previewPassword()
  const home = new URL('/', request.url)
  if (!password) return NextResponse.redirect(home, 303)

  const form = await request.formData().catch(() => null)
  const attempt = String(form?.get('password') ?? '')
  const ok = attempt.length > 0 && constantTimeEqual(attempt, password)
  if (!ok) {
    await new Promise((resolve) => setTimeout(resolve, 750)) // slows down guessing
    return NextResponse.redirect(new URL('/coming-soon?wrong=1', request.url), 303)
  }

  const response = NextResponse.redirect(home, 303)
  response.cookies.set(PREVIEW_COOKIE, await previewToken(sessionSecret(), password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: PREVIEW_COOKIE_MAX_AGE,
  })
  return response
}
