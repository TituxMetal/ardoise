import { describe, expect, it, vi } from 'vite-plus/test'
import { DEMO_PASSWORD } from '~/shared/application'
import type { DemoAccountLookup, UserRepository } from '~/users/domain'
import { demoSwitch } from './demoSwitch.uc'

const lea: DemoAccountLookup = { id: 'lea', name: 'Léa', email: 'lea@ardoise.test' }

const fakeUsers = (demo: DemoAccountLookup[]): UserRepository => ({
  rename: async () => {},
  count: async () => demo.length,
  hasEmail: async () => false,
  listDemo: async () => demo.map(account => ({ ...account })),
  findDemoById: async userId => demo.find(account => account.id === userId) ?? null,
  isDemoAccount: async userId => demo.some(account => account.id === userId)
})

const createSwitch = (demo: DemoAccountLookup[]) => {
  const signIn = vi.fn(async () => ['better-auth.session_token=signed; Path=/'])
  return { signIn, switchIdentity: demoSwitch({ users: fakeUsers(demo), signIn }) }
}

describe('demoSwitch', () => {
  it('hands back the cookies the server-side sign-in produced', async () => {
    const { switchIdentity } = createSwitch([lea])

    const cookies = await switchIdentity('lea')

    expect(cookies).toEqual(['better-auth.session_token=signed; Path=/'])
  })

  it('signs in with the account email and the published demo password', async () => {
    const { switchIdentity, signIn } = createSwitch([lea])

    await switchIdentity('lea')

    expect(signIn).toHaveBeenCalledExactlyOnceWith({
      email: 'lea@ardoise.test',
      password: DEMO_PASSWORD
    })
  })

  it('refuses a User who is not a Demo account', async () => {
    const { switchIdentity } = createSwitch([lea])

    await expect(switchIdentity('vrai')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('refuses an id that does not exist exactly as a User who is not a Demo account', async () => {
    const { switchIdentity } = createSwitch([lea])

    const real = await switchIdentity('vrai').catch((error: unknown) => error)
    const unknown = await switchIdentity('no-such-user').catch((error: unknown) => error)

    expect(real).toEqual(unknown)
  })

  it('never signs in when it refuses, so a real User is not a sign-in attempt', async () => {
    const { switchIdentity, signIn } = createSwitch([lea])

    await switchIdentity('vrai').catch(() => null)

    expect(signIn).not.toHaveBeenCalled()
  })
})
