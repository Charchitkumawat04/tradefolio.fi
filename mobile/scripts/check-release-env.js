#!/usr/bin/env node
// Release gate for the build environment (review A08): `npm run check:release-env`.
// Fails (exit 1) when the environment a release build would see could send the session bearer somewhere it should not go:
//   - EXPO_PUBLIC_DEVICE_LOOPBACK is set to anything (it is for device-test builds only);
//   - EXPO_PUBLIC_API_URL is missing, or is not a bare https origin (no http, no path, no credentials);
//   - EXPO_PUBLIC_API_ORIGIN_PIN is set and the API URL is not exactly that origin;
//   - EXPO_PUBLIC_DIARY_PAYWALL is not set explicitly to 0, 1, true or false (T-PD-10).
// A missing pin is reported but does not fail: set it to the deployed Worker's origin for the final build.
// Values are read the way Expo reads them: the shell first, then .env.production.local, .env.local, .env.production, .env.
// Only the API URL, the pin and the names of offending variables are ever printed.
//
// Usage: node scripts/check-release-env.js [directory-with-.env-files]

const fs = require('node:fs')
const path = require('node:path')

const dir = path.resolve(process.argv[2] || path.join(__dirname, '..'))
const FILES = ['.env.production.local', '.env.local', '.env.production', '.env']
const NAMES = [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_API_ORIGIN_PIN',
  'EXPO_PUBLIC_DEVICE_LOOPBACK',
  'EXPO_PUBLIC_DIARY_PAYWALL',
  'EXPO_PUBLIC_PAYEE_SHA256',
]

function parseEnvFile(text) {
  const out = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    let value = m[2]
    const quoted = /^(['"])(.*)\1$/.exec(value)
    if (quoted) value = quoted[2]
    else value = value.replace(/\s+#.*$/, '')
    out[m[1]] = value
  }
  return out
}

function readEnv() {
  const env = {}
  for (const name of NAMES) if (process.env[name] !== undefined) env[name] = process.env[name]
  for (const file of FILES) {
    let text
    try {
      text = fs.readFileSync(path.join(dir, file), 'utf8')
    } catch {
      continue
    }
    const parsed = parseEnvFile(text)
    for (const name of NAMES) if (env[name] === undefined && parsed[name] !== undefined) env[name] = parsed[name]
  }
  return env
}

const HOST = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/

/** `https://host[:port]` (a trailing slash allowed) as a normalized origin, or null. */
function httpsOrigin(raw) {
  const m = /^https:\/\/([^/?#@\s]+)\/?$/i.exec((raw || '').trim())
  if (!m) return null
  const hostPort = m[1].toLowerCase()
  const pm = /^([^:]+)(?::(\d{1,5}))?$/.exec(hostPort)
  if (!pm || !HOST.test(pm[1])) return null
  if (pm[2] !== undefined && (Number(pm[2]) < 1 || Number(pm[2]) > 65535)) return null
  return `https://${hostPort}`
}

const env = readEnv()
const problems = []

const loopback = env.EXPO_PUBLIC_DEVICE_LOOPBACK
if (loopback !== undefined && loopback.trim() !== '') {
  problems.push('EXPO_PUBLIC_DEVICE_LOOPBACK is set. It is for device-test builds only; unset it for a release build.')
}

// T-PD-10 (EL): the diary paywall is on or off on purpose, never by a missing variable.
const paywall = (env.EXPO_PUBLIC_DIARY_PAYWALL || '').trim().toLowerCase()
if (!['0', '1', 'true', 'false'].includes(paywall)) {
  problems.push('EXPO_PUBLIC_DIARY_PAYWALL must be set explicitly to 0, 1, true or false for a release build.')
}

const url = (env.EXPO_PUBLIC_API_URL || '').trim()
const origin = httpsOrigin(url)
if (!url) problems.push('EXPO_PUBLIC_API_URL is not set. A release build needs the https origin of the API.')
else if (!origin) problems.push(`EXPO_PUBLIC_API_URL (${url}) is not a bare https origin such as https://host.example.`)

const pinRaw = (env.EXPO_PUBLIC_API_ORIGIN_PIN || '').trim()
if (pinRaw) {
  const pin = httpsOrigin(pinRaw)
  if (!pin) problems.push(`EXPO_PUBLIC_API_ORIGIN_PIN (${pinRaw}) is not a bare https origin.`)
  else if (origin && origin !== pin) {
    problems.push(`EXPO_PUBLIC_API_URL (${origin}) is not the origin in EXPO_PUBLIC_API_ORIGIN_PIN (${pin}).`)
  }
} else {
  console.log('Note: EXPO_PUBLIC_API_ORIGIN_PIN is not set. Set it to the deployed API origin for the final build.')
}

// T-PD-14 P1.3: the payee is pinned in the build by the hex SHA-256 of its address (src/features/subscription/payee.ts).
// Required when the paywall is on. Without it the app pays nothing: subscriptions and restart fees are refused. Its value
// is never printed.
const paywallOn = ['1', 'true', 'on', 'yes'].includes((env.EXPO_PUBLIC_DIARY_PAYWALL || '').trim().toLowerCase())
const payee = (env.EXPO_PUBLIC_PAYEE_SHA256 || '').trim().toLowerCase()
if (payee && !/^[0-9a-f]{64}$/.test(payee)) {
  problems.push('EXPO_PUBLIC_PAYEE_SHA256 is not 64 hex characters (the SHA-256 of the payee address).')
} else if (!payee && paywallOn) {
  problems.push('EXPO_PUBLIC_PAYEE_SHA256 is not set, and the paywall is on. Set it to the SHA-256 of the payee address.')
} else if (!payee) {
  console.log('Note: EXPO_PUBLIC_PAYEE_SHA256 is not set. This build will refuse every payment and every restart fee.')
}

if (problems.length) {
  for (const p of problems) console.error(`check:release-env FAIL: ${p}`)
  process.exit(1)
}
console.log(`check:release-env OK: API origin ${origin}${pinRaw ? ' (matches the pin)' : ''}; no loopback flag.`)
