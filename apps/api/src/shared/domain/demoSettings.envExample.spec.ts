import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { demoSettingsFrom } from './demoSettings.rule'

// The environment example is a file this repo ships, so it is read as it ships
// rather than transcribed: a quoted value there is a value the API never reads,
// and only the file's own text can prove it.
const examplePath = fileURLToPath(new URL('../../../.env.example', import.meta.url))

// The demo lines are commented out so the file stays a template that leaves demo
// mode off; the marker keeping them optional is the only thing dropped here. A
// quoted value stays quoted, because that is what a reader would copy.
const demoEnvFromExample = (text: string): Record<string, string> => {
  const env: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.startsWith('# ') ? raw.slice(2) : raw
    const at = line.indexOf('=')
    if (!line.startsWith('DEMO_') || at === -1) continue
    env[line.slice(0, at)] = line.slice(at + 1)
  }
  return env
}

const demoEnv = (): Record<string, string> => demoEnvFromExample(readFileSync(examplePath, 'utf8'))

describe('the demo lines of apps/api/.env.example', () => {
  it('offer the three variables bare, since the API reads exact values and falls back quietly', () => {
    const env = demoEnv()

    expect(
      Object.keys(env).sort(),
      'apps/api/.env.example must still offer DEMO_MODE, DEMO_RESET_TTL and DEMO_RESET_MIN_INTERVAL (commented out): a missing variable leaves demo mode off or replaces an interval with its default.'
    ).toEqual(['DEMO_MODE', 'DEMO_RESET_MIN_INTERVAL', 'DEMO_RESET_TTL'])
    for (const [name, value] of Object.entries(env)) {
      expect(
        value,
        `apps/api/.env.example must show ${name} without quotes: a quoted value is not one the API reads, so it is silently ignored.`
      ).not.toMatch(/["']/)
    }
  })

  it('turn demo mode on when copied, so DEMO_MODE is the literal true', () => {
    const env = demoEnv()

    const settings = demoSettingsFrom(env)

    expect(
      settings.demoMode,
      'apps/api/.env.example must offer DEMO_MODE=true without quotes: a quoted value is not the literal the API compares against, so a visitor copying the line gets a normal app and no explanation.'
    ).toBe(true)
  })

  it('come out in whole seconds, so the intervals are not replaced by the defaults', () => {
    const env = demoEnv()

    const settings = demoSettingsFrom(env)

    expect(
      settings.resetTtlMs,
      'apps/api/.env.example must offer DEMO_RESET_TTL=86400 as a bare whole number of seconds: quoted or missing, the rule accepts no value here and falls back to its 24 h default.'
    ).toBe(86400 * 1000)
    expect(
      settings.resetMinIntervalMs,
      'apps/api/.env.example must offer DEMO_RESET_MIN_INTERVAL=300 as a bare whole number of seconds: quoted or missing, the rule accepts no value here and falls back to its 5 min default.'
    ).toBe(300 * 1000)
  })
})
