import { seedDemoData, type DemoDatasetDeps, type DemoSeedOutcome } from '~/shared/application'

/** The seed's own deps, plus the one thing the boot decides: whether this is a demo instance. */
export type DemoSeedOnBootDeps = DemoDatasetDeps & { demoMode: boolean }

/**
 * What a boot did: either it seeded, or it wrote nothing and says why. The two
 * silent cases are kept apart so the start-up log can tell an operator which one
 * they are looking at.
 */
export type DemoSeedOnBootOutcome =
  | { seeded: false; reason: 'demo-mode-off' }
  | { seeded: false; reason: 'not-empty' }
  | Extract<DemoSeedOutcome, { seeded: true }>

/**
 * The boot entry point of the demo dataset. `DEMO_MODE` absorbs the old seed
 * toggle: a demo instance seeds itself on an empty user table, so a fresh volume
 * comes up populated with no second variable to remember, and a normal instance
 * never writes an account whose password is published.
 */
export const demoSeedOnBoot = async (deps: DemoSeedOnBootDeps): Promise<DemoSeedOnBootOutcome> => {
  if (!deps.demoMode) {
    return { seeded: false, reason: 'demo-mode-off' }
  }

  const outcome = await seedDemoData(deps)
  return outcome.seeded ? outcome : { seeded: false, reason: 'not-empty' }
}
