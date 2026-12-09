import { describe, expect, it } from 'vite-plus/test'
import { demoEnvFrom, envExampleText } from './envExample'

describe('envExampleText', () => {
  it('reads the example the repo ships, not a transcription of it', () => {
    const text = envExampleText()

    expect(text).toContain('DATABASE_URL=')
    expect(text).toContain('# DEMO_MODE=')
  })
})

describe('demoEnvFrom', () => {
  it('reads a demo line a comment marker keeps optional', () => {
    const env = demoEnvFrom('# DEMO_MODE=true\n')

    expect(env).toEqual({ DEMO_MODE: 'true' })
  })

  it('keeps a quoted value quoted, since the quote is what a reader would copy', () => {
    const env = demoEnvFrom('# DEMO_RESET_TTL="86400"\n')

    expect(env).toEqual({ DEMO_RESET_TTL: '"86400"' })
  })

  it('ignores every line that is not a demo variable', () => {
    const env = demoEnvFrom('DATABASE_URL="file:./dev.db"\n# The demo flag, off.\nDEMO_MODE=true\n')

    expect(Object.keys(env)).toEqual(['DEMO_MODE'])
  })
})
