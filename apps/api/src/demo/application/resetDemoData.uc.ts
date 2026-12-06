import {
  createDemoAccount,
  demoAccounts,
  DEMO_PASSWORD,
  writeDemoDataset,
  type DemoAccounts,
  type DemoSeedDeps
} from '~/shared/application'
import type { DemoCredentials, DemoSignIn } from '../domain'

/**
 * Everything the Reset writes with: the dataset's own writes, better-auth's two
 * credential capacities, and one real sign-in to prove the password works.
 */
export type ResetDemoDeps = DemoSeedDeps & {
  credentials: DemoCredentials
  signIn: DemoSignIn
}

const restoreDemoAccount = async (
  deps: ResetDemoDeps,
  account: { id: string },
  name: string
): Promise<{ id: string; name: string }> => {
  await deps.users.rename(account.id, name)
  await deps.credentials.restorePassword(account.id, DEMO_PASSWORD)
  return { id: account.id, name }
}

/**
 * The Reset: the demo dataset back exactly as it was seeded, without touching a
 * real User's own Groups, name, seats or session. It runs at an instant passed in,
 * never a clock read here, so the demo's days follow the Reset and a spec decides
 * what "now" is.
 *
 * The order is load-bearing. Names and hashes first, because a renaming visitor
 * poisons every seat the account holds and the published password is the only door
 * in; the Demo Groups next, cascade included, because the dataset is replayed from
 * an empty slate; the dataset after that, through the same use cases a browser
 * uses, so every Balance still derives from the domain rules; the Demo accounts'
 * sessions then, and only theirs; one real sign-in last, because a hash written in
 * the wrong format is not rejected on write — it fails later as a wrong password,
 * which is indistinguishable from the real thing; and that probe session deleted
 * straight after, since a Reset signs nobody in.
 */
export const resetDemoData =
  (deps: ResetDemoDeps) =>
  async (now: Date): Promise<void> => {
    const existing = new Map(
      (await deps.users.listDemo()).map(account => [account.email, account] as const)
    )
    const accounts = {} as DemoAccounts

    for (const account of demoAccounts) {
      const found = existing.get(account.email)
      accounts[account.key] = found
        ? await restoreDemoAccount(deps, found, account.name)
        : await createDemoAccount(deps, account)
    }

    await deps.groups.deleteDemo()

    await writeDemoDataset({ ...deps, now }, accounts)

    await deps.credentials.deleteDemoSessions()

    await deps.signIn(demoAccounts[0].email, DEMO_PASSWORD)

    // The probe is a real session, and nothing keeps it: a Reset is a server action,
    // nobody is signed in by it. Deleting the demo sessions again leaves behind no
    // session this use case created — and still none of a real User's.
    await deps.credentials.deleteDemoSessions()
  }
