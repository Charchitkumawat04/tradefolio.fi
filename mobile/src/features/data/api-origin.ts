// Which server the app talks to (review A08). The session bearer is attached to every authenticated call, so the base
// origin must be one we trust: HTTPS in a release build, plain HTTP only for a loopback/emulator host in development.
// Pure and regex-based (no reliance on the platform URL class) so it is unit-tested.

const HOST = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/
// Development hosts that reach the founder's local Worker: the phone through `adb reverse`, or the Android emulator.
const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2'])

export const DEV_API_ORIGIN = 'http://localhost:8787'

/**
 * `raw` is EXPO_PUBLIC_API_URL. Returns the normalized origin (scheme://host[:port], no path), or null when it is
 * missing or not acceptable: callers must then refuse to make any request.
 */
export function resolveApiOrigin(
  raw: string | undefined,
  dev: boolean,
  deviceLoopback = false,
  pin?: string,
): string | null {
  const origin = resolveUnpinned(raw, dev, deviceLoopback)
  // EXPO_PUBLIC_API_ORIGIN_PIN (A08): in a release build the configured origin must be exactly this one, or the client
  // has no origin and makes no request. A pin that is not itself a plain https origin pins nothing usable: fail closed.
  const wanted = pin?.trim()
  if (dev || !wanted) return origin
  const pinned = resolveUnpinned(wanted, false, false)
  return origin !== null && pinned !== null && origin === pinned ? origin : null
}

function resolveUnpinned(raw: string | undefined, dev: boolean, deviceLoopback: boolean): string | null {
  const value = raw?.trim()
  if (!value) return dev ? DEV_API_ORIGIN : null
  const m = /^(https?):\/\/([^/?#@\s]+)\/?$/i.exec(value)
  if (!m) return null // wrong scheme, credentials, path, query or fragment
  const scheme = m[1]!.toLowerCase()
  const hostPort = m[2]!.toLowerCase()
  const pm = /^([^:]+)(?::(\d{1,5}))?$/.exec(hostPort)
  if (!pm) return null
  const host = pm[1]!
  const port = pm[2]
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return null
  if (!HOST.test(host)) return null
  if (scheme === 'https') return `https://${hostPort}`
  // Plain HTTP: development only, and only to a local host.
  if (dev && DEV_HOSTS.has(host)) return `http://${hostPort}`
  // Device-test release builds (explicit build-time opt-in EXPO_PUBLIC_DEVICE_LOOPBACK=true): the phone's own loopback
  // only, which reaches the Mac solely through `adb reverse`. The token never leaves the device over the network.
  if (deviceLoopback && (host === 'localhost' || host === '127.0.0.1')) return `http://${hostPort}`
  return null
}

/** True if `url` is on `origin` exactly (scheme, host and port), not merely a string prefix such as origin.evil.example. */
export function isOnOrigin(url: string, origin: string): boolean {
  return url === origin || url.startsWith(`${origin}/`) || url.startsWith(`${origin}?`)
}
