/**
 * The demo clock (spec 7.1). It defaults to the current time, so the demo always
 * looks current. Opening the application with ?now=2026-12-19T21:00 fixes it for
 * that browser session (until the page is reloaded without the parameter).
 */
function readOverride(): Date | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('now')
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const override = readOverride()

export function demoNow(): Date {
  return override ? new Date(override) : new Date()
}

export const isDemoClockFixed = () => override !== null
