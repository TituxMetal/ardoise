import { DEMO_INVITE_SECRET } from '~/shared/application'
import type { DemoSeedOnBootOutcome } from './demoSeedOnBoot.uc'

/**
 * What a boot says about the demo dataset, in one line: the Groups it wrote and what
 * they hold, or which of the two silent cases left it alone. The API entry point and
 * the seed entry point log this same sentence, so an operator reads the same answer
 * whichever one ran, and a normal instance says why it seeded nothing.
 */
export const demoSeedNotice = (outcome: DemoSeedOnBootOutcome): string => {
  if (!outcome.seeded) {
    return outcome.reason === 'demo-mode-off'
      ? 'Demo dataset skipped: DEMO_MODE is not true.'
      : 'Demo dataset skipped: the user table is not empty.'
  }

  const { groups } = outcome
  const count = (pick: (group: (typeof groups)[number]) => number) =>
    groups.reduce((sum, group) => sum + pick(group), 0)

  return (
    `Demo dataset seeded: ${groups.map(group => group.name).join(', ')}; ` +
    `Expenses: ${count(group => group.expenses.length)}, ` +
    `Services: ${count(group => group.services.length)}, ` +
    `Paybacks: ${count(group => group.paybacks.length)}; ` +
    `free seat at /invites/${DEMO_INVITE_SECRET}`
  )
}
