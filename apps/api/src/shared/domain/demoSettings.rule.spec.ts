import { describe, expect, it } from 'vite-plus/test'
import { demoEnvFrom, envExampleText } from '../test'
import { defaultDemoSettings, demoSettingsFrom } from './demoSettings.rule'

const HOUR = 60 * 60 * 1000

describe('defaultDemoSettings', () => {
  it('is off, so an instance without the flag is the app it always was', () => {
    expect(defaultDemoSettings.demoMode).toBe(false)
  })

  it('holds a Reset due a day after the last one and a button held to five minutes', () => {
    expect(defaultDemoSettings.resetTtlMs).toBe(24 * HOUR)
    expect(defaultDemoSettings.resetMinIntervalMs).toBe(5 * 60 * 1000)
  })

  it('reads the current instant when no clock is injected', () => {
    const before = Date.now()

    const now = defaultDemoSettings.now().getTime()

    expect(now).toBeGreaterThanOrEqual(before)
  })
})

describe('demoSettingsFrom', () => {
  it('changes nothing without a variable, so an empty environment is today', () => {
    expect(demoSettingsFrom({})).toEqual({
      demoMode: false,
      resetTtlMs: 24 * HOUR,
      resetMinIntervalMs: 5 * 60 * 1000,
      now: expect.any(Function)
    })
  })

  it('turns demo mode on for DEMO_MODE=true only', () => {
    expect(demoSettingsFrom({ DEMO_MODE: 'true' }).demoMode).toBe(true)
    expect(demoSettingsFrom({ DEMO_MODE: '1' }).demoMode).toBe(false)
    expect(demoSettingsFrom({ DEMO_MODE: 'false' }).demoMode).toBe(false)
  })

  it('reads the two intervals as whole seconds', () => {
    const settings = demoSettingsFrom({ DEMO_RESET_TTL: '3600', DEMO_RESET_MIN_INTERVAL: '30' })

    expect(settings.resetTtlMs).toBe(HOUR)
    expect(settings.resetMinIntervalMs).toBe(30 * 1000)
  })

  it('falls back to the default for an interval that is not a positive whole number', () => {
    for (const value of ['', 'zero', '0', '-60', '1.5']) {
      const settings = demoSettingsFrom({ DEMO_RESET_TTL: value, DEMO_RESET_MIN_INTERVAL: value })

      expect(settings.resetTtlMs).toBe(24 * HOUR)
      expect(settings.resetMinIntervalMs).toBe(5 * 60 * 1000)
    }
  })
})

// The environment example is a template: its demo lines stay commented out so demo
// mode is off until someone opts in, so the file's own text is the input here, never
// a copy.
//
// The values it shows are bare, with no quotes, because the same three lines reach an
// instance through two paths that read quotes differently. Copied into
// `apps/api/.env`, Bun's dotenv loader strips surrounding quotes, so a quoted value
// arrives bare and works. Substituted into a stack's environment — `docker/compose.yaml`
// passes `${DEMO_MODE:-false}` verbatim, no parser in the way — the quotes survive, and
// `demoSettingsFrom` compares against the literal `'true'` or reads digits only, so the
// flag stays off and an interval falls back to its default. Only the bare literal is
// read the same by both paths, which is why the file teaches that one form.
//
// The example shows 86400 and 300, which are exactly the two defaults. That is why
// the cases below read a non-default text as well: quoting the file's own numbers
// falls back to the same numbers, so the file alone cannot tell a value read from a
// default re-read.
describe('apps/api/.env.example, fed to the rule as a reader would copy it', () => {
  it('offers the three demo variables, each on a commented line, without a quote', () => {
    const text = envExampleText()
    const env = demoEnvFrom(text)

    expect(
      Object.keys(env).sort(),
      'apps/api/.env.example must still offer DEMO_MODE, DEMO_RESET_MIN_INTERVAL and DEMO_RESET_TTL: a missing variable leaves demo mode off or an interval at its default, with nothing said about it.'
    ).toEqual(['DEMO_MODE', 'DEMO_RESET_MIN_INTERVAL', 'DEMO_RESET_TTL'])
    for (const [name, value] of Object.entries(env)) {
      expect(
        value,
        `apps/api/.env.example must show ${name} bare: Bun strips the quotes of a value copied into apps/api/.env, but a stack's environment passes the quotes through and the rule then misses the literal, so the bare value is the only one both paths read alike.`
      ).not.toMatch(/["']/)
    }
    for (const name of Object.keys(env)) {
      expect(
        text,
        `apps/api/.env.example must keep ${name} commented out: the file is a template that leaves demo mode off until it is copied.`
      ).toMatch(new RegExp(`^# ${name}=`, 'm'))
    }
    expect(
      text.split('\n').filter(line => line.startsWith('DEMO_')),
      'apps/api/.env.example must keep every DEMO_ declaration behind "# ": an uncommented line would turn demo mode on, or pull an interval off its default, the moment the file is copied, and a template decides nothing by itself.'
    ).toEqual([])
  })

  it('turns demo mode on and reads both intervals as the seconds it shows', () => {
    const settings = demoSettingsFrom(demoEnvFrom(envExampleText()))

    expect(
      settings.demoMode,
      'apps/api/.env.example must offer DEMO_MODE=true bare: apps/api/.env survives a quote because Bun strips it, but a stack environment does not, and there a quoted or missing value is not the literal true the rule compares against — the reader gets a normal app and no explanation.'
    ).toBe(true)
    expect(
      settings.resetTtlMs,
      'apps/api/.env.example must show DEMO_RESET_TTL=86400 as a bare whole number of seconds: the rule reads digits only, and anything else leaves the 24 h default in place with no word to the reader.'
    ).toBe(86400 * 1000)
    expect(
      settings.resetMinIntervalMs,
      'apps/api/.env.example must show DEMO_RESET_MIN_INTERVAL=300 as a bare whole number of seconds: the rule reads digits only, and anything else leaves the 5 min default in place with no word to the reader.'
    ).toBe(300 * 1000)
  })

  it('turns demo mode off as soon as a quote comes back through a stack environment, so the case above is not vacuous', () => {
    const quoted = envExampleText().replace('# DEMO_MODE=true', '# DEMO_MODE="true"')

    expect(
      quoted,
      'the negative control needs the demo flag to be in the file before it can quote it.'
    ).toContain('# DEMO_MODE="true"')
    expect(
      demoSettingsFrom(demoEnvFrom(quoted)).demoMode,
      'a quoted DEMO_MODE must read as off here: these are the bytes a stack environment receives, where nothing strips the quotes and the rule misses its literal. That is the failure the case above would miss if it asserted nothing the file decides.'
    ).toBe(false)
  })

  it('carries a non-default interval through the same pipeline, so it reads the file rather than its defaults', () => {
    const text = '# DEMO_MODE=true\n# DEMO_RESET_TTL=7200\n# DEMO_RESET_MIN_INTERVAL=120\n'

    const settings = demoSettingsFrom(demoEnvFrom(text))

    expect(
      settings.resetTtlMs,
      'a bare DEMO_RESET_TTL=7200 must come back as 7200 s: if the defaults were being re-read, the file would show 86400 forever.'
    ).toBe(7200 * 1000)
    expect(
      settings.resetMinIntervalMs,
      'a bare DEMO_RESET_MIN_INTERVAL=120 must come back as 120 s: if the defaults were being re-read, the file would show 300 forever.'
    ).toBe(120 * 1000)
  })

  it('falls back to the defaults when a quote comes back around a non-default interval', () => {
    const quoted = '# DEMO_MODE=true\n# DEMO_RESET_TTL="7200"\n# DEMO_RESET_MIN_INTERVAL="120"\n'

    const settings = demoSettingsFrom(demoEnvFrom(quoted))

    expect(
      settings.resetTtlMs,
      'a quoted interval must fall back to the 24 h default in a stack environment, where the quotes survive. The change is visible here because the text above asks for 7200 s; the example shows 86400, the default itself, so it could not tell this apart.'
    ).toBe(86400 * 1000)
    expect(
      settings.resetMinIntervalMs,
      'a quoted interval must fall back to the 5 min default in a stack environment, where the quotes survive. The change is visible here because the text above asks for 120 s; the example shows 300, the default itself, so it could not tell this apart.'
    ).toBe(300 * 1000)
  })
})
