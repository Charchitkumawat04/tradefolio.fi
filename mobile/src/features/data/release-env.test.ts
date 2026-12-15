import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// `npm run check:release-env` (scripts/check-release-env.js): run as a real process, in an empty directory so no .env
// file of the checkout is read, with only the variables a case sets.
const SCRIPT = path.resolve(__dirname, '../../../scripts/check-release-env.js')

function run(env: Record<string, string>, files: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'release-env-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text)
  const r = spawnSync(process.execPath, [SCRIPT, dir], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...env } as unknown as NodeJS.ProcessEnv,
  })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

const GOOD = { EXPO_PUBLIC_API_URL: 'https://tradefolio-api.example.workers.dev', EXPO_PUBLIC_DIARY_PAYWALL: '0' }

describe('check:release-env: the diary paywall flag is set on purpose (T-PD-10, EL)', () => {
  it('fails when EXPO_PUBLIC_DIARY_PAYWALL is missing, empty or not 0/1/true/false', () => {
    for (const v of [undefined, '', ' ', 'yes', 'maybe']) {
      const env: Record<string, string> = { EXPO_PUBLIC_API_URL: GOOD.EXPO_PUBLIC_API_URL }
      if (v !== undefined) env.EXPO_PUBLIC_DIARY_PAYWALL = v
      const r = run(env)
      expect(r.code, String(v)).toBe(1)
      expect(r.out, String(v)).toMatch(/EXPO_PUBLIC_DIARY_PAYWALL/)
    }
  })

  it('passes when it is set explicitly, from the shell or an .env file', () => {
    // With the paywall on, T-PD-14 P1.3 also requires the payee digest (a placeholder here, not a real address's hash).
    const digest = { EXPO_PUBLIC_PAYEE_SHA256: 'a'.repeat(64) }
    for (const v of ['0', '1', 'true', 'false'])
      expect(run({ ...GOOD, ...digest, EXPO_PUBLIC_DIARY_PAYWALL: v }).code, v).toBe(0)
    expect(
      run({ EXPO_PUBLIC_API_URL: GOOD.EXPO_PUBLIC_API_URL, ...digest }, { '.env': 'EXPO_PUBLIC_DIARY_PAYWALL=1\n' }).code,
    ).toBe(0)
  })
})

describe('check:release-env (A08)', () => {
  it('passes for an https API URL with no loopback flag', () => {
    expect(run(GOOD).code).toBe(0)
  })

  it('passes when the URL equals the pin, and says when there is no pin', () => {
    expect(run({ ...GOOD, EXPO_PUBLIC_API_ORIGIN_PIN: GOOD.EXPO_PUBLIC_API_URL }).code).toBe(0)
    expect(run(GOOD).out).toMatch(/ORIGIN_PIN is not set/)
  })

  it('fails when the API URL is missing, plain http, or not a bare https origin', () => {
    for (const url of [
      '',
      'http://tradefolio-api.example.workers.dev',
      'http://localhost:8787',
      'https://x.example/path',
      'ftp://x.example',
      'tradefolio-api.example.workers.dev',
    ]) {
      const r = run(url ? { EXPO_PUBLIC_API_URL: url } : {})
      expect(r.code, url).toBe(1)
      expect(r.out, url).toMatch(/EXPO_PUBLIC_API_URL/)
    }
  })

  it('fails when the device-loopback flag is set to anything', () => {
    for (const v of ['true', '1', 'false', 'yes']) {
      const r = run({ ...GOOD, EXPO_PUBLIC_DEVICE_LOOPBACK: v })
      expect(r.code, v).toBe(1)
      expect(r.out).toMatch(/EXPO_PUBLIC_DEVICE_LOOPBACK/)
    }
  })

  it('fails when a pin is set and the API URL is a different origin', () => {
    const r = run({ ...GOOD, EXPO_PUBLIC_API_ORIGIN_PIN: 'https://other.example' })
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/PIN/)
  })

  it('reads the .env files Expo would read: a loopback flag there fails the check too', () => {
    expect(run(GOOD, { '.env.production': 'EXPO_PUBLIC_DEVICE_LOOPBACK=true\n' }).code).toBe(1)
    // T-PD-10: the paywall flag must be set too; here it comes from the same file.
    expect(
      run(
        {},
        {
          '.env':
            'EXPO_PUBLIC_API_URL="https://tradefolio-api.example.workers.dev"\n# comment\nEXPO_PUBLIC_DIARY_PAYWALL=0\n',
        },
      ).code,
    ).toBe(0)
    expect(run({}, { '.env.local': 'EXPO_PUBLIC_API_URL=http://localhost:8787\n' }).code).toBe(1)
  })

  it('the shell value wins over a file value, as in Expo', () => {
    expect(run(GOOD, { '.env': 'EXPO_PUBLIC_API_URL=http://localhost:8787\n' }).code).toBe(0)
  })

  it('never prints the value of anything but the API URL, the pin and the flag name', () => {
    const r = run({ ...GOOD, EXPO_PUBLIC_DEVICE_LOOPBACK: 'true', SECRET_THING: 'hunter2' })
    expect(r.out).not.toContain('hunter2')
  })
})

describe('T-PD-14 P1.3: the payee digest is required when the paywall is on', () => {
  const DIGEST = 'a'.repeat(64)
  it('paywall on and no digest, or a malformed one: fails, naming the variable', () => {
    for (const v of [undefined, '', 'abc', 'g'.repeat(64)]) {
      const r = run({ ...GOOD, EXPO_PUBLIC_DIARY_PAYWALL: 'true', ...(v === undefined ? {} : { EXPO_PUBLIC_PAYEE_SHA256: v }) })
      expect(r.code, String(v)).toBe(1)
      expect(r.out).toMatch(/EXPO_PUBLIC_PAYEE_SHA256/)
    }
  })
  it('paywall on with a 64-hex digest: passes, and the digest is never printed', () => {
    const r = run({ ...GOOD, EXPO_PUBLIC_DIARY_PAYWALL: 'true', EXPO_PUBLIC_PAYEE_SHA256: DIGEST })
    expect(r.code).toBe(0)
    expect(r.out).not.toContain(DIGEST)
  })
  it('paywall off and no digest: passes with a note that restart fees and payments will be refused', () => {
    const r = run(GOOD)
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/EXPO_PUBLIC_PAYEE_SHA256 is not set/)
  })
})
