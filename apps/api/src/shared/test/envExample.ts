import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// A spec reads the environment example as the repo ships it rather than
// transcribing it: a quoted value there is a value the API never reads, and only
// the file's own text can prove that. A copy would pass whatever its author wrote.
const examplePath = fileURLToPath(new URL('../../../.env.example', import.meta.url))

/** The shipped `apps/api/.env.example`, exactly as a reader would open it. */
export const envExampleText = (): string => readFileSync(examplePath, 'utf8')

/**
 * The demo variables a text offers, keyed as a reader would copy them. The comment
 * marker that keeps a line optional is the only thing dropped, so a quoted value
 * stays quoted: the quote is what the reader would paste, and hiding it here would
 * let the example teach a value the API never reads.
 */
export const demoEnvFrom = (text: string): Record<string, string> => {
  const env: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.startsWith('# ') ? raw.slice(2) : raw
    const at = line.indexOf('=')
    if (!line.startsWith('DEMO_') || at === -1) continue
    env[line.slice(0, at)] = line.slice(at + 1)
  }
  return env
}
