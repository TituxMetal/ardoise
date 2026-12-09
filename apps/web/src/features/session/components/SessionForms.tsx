import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { DemoSwitch, demoClient, useDemoStatus, type DemoClient } from '~features/demo'
import { SignInForm } from './SignInForm'
import { SignUpForm } from './SignUpForm'

const tabs = [
  { id: 'sign-up', label: 'Inscription' },
  { id: 'sign-in', label: 'Connexion' }
] as const

export type AuthTab = (typeof tabs)[number]['id']

type Props = {
  client?: DemoClient
}

export const SessionForms = ({ client = demoClient }: Props = {}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>('sign-up')
  // One signal, two consequences: the same `/demo/status` 404 that keeps the
  // panel away also keeps the registration path unadvertised. A demo instance
  // closes sign-up on the server, so offering the tab would only invite a 404.
  // When it answers, its Demo accounts are the one click a visitor needs. While
  // the answer is in flight neither is offered: only sign-in, the one door open on
  // every instance, and no tab list - a visitor who is about to see "Inscription"
  // appear should not first be shown a switcher of one door.
  const { read } = useDemoStatus(client)
  const baseId = useId()
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const panelIds: Record<AuthTab, string> = {
    'sign-up': `${baseId}-panel-sign-up`,
    'sign-in': `${baseId}-panel-sign-in`
  }
  const tabIds: Record<AuthTab, string> = {
    'sign-up': `${baseId}-tab-sign-up`,
    'sign-in': `${baseId}-tab-sign-in`
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex(tab => tab.id === activeTab)
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: tabs.length - 1
    }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    const target = (next + tabs.length) % tabs.length
    setActiveTab(tabs[target].id)
    tabRefs.current[target]?.focus()
  }

  // A read in flight and a demo whose Reset failed both forbid advertising registration:
  // the first says nothing yet, the second says the instance answers 404 to sign-up.
  if (read.kind === 'pending' || read.kind === 'unavailable') {
    return (
      <section className="mx-auto w-full max-w-sm" aria-label="Authentification">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-6">
          {read.kind === 'unavailable' ? (
            <p className="text-sm text-dim">
              La démo ne peut pas être restaurée pour le moment : l’inscription reste fermée.
            </p>
          ) : null}
          <SignInForm />
        </div>
      </section>
    )
  }

  if (read.kind === 'demo') {
    return (
      <section className="mx-auto w-full max-w-sm" aria-label="Authentification">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-6">
          <p className="text-sm text-dim">Instance de démonstration : l’inscription est fermée.</p>
          <SignInForm />
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-semibold">Entrer dans la démo</p>
            <p className="text-sm text-dim">
              Un clic suffit : vous devenez ce compte de démonstration, sans mot de passe.
            </p>
            <DemoSwitch accounts={read.status.accounts} client={client} />
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto w-full max-w-sm" aria-label="Authentification">
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-6">
        <div
          role="tablist"
          aria-label="Choisir le formulaire"
          onKeyDown={onKeyDown}
          className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1"
        >
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              ref={node => {
                tabRefs.current[index] = node
              }}
              type="button"
              role="tab"
              id={tabIds[tab.id]}
              aria-selected={activeTab === tab.id}
              aria-controls={panelIds[tab.id]}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              className={`h-11 rounded-md px-3 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'bg-accent text-on-accent'
                  : 'text-dim hover:bg-surface hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={panelIds['sign-up']}
          aria-labelledby={tabIds['sign-up']}
          hidden={activeTab !== 'sign-up'}
        >
          <SignUpForm />
        </div>
        <div
          role="tabpanel"
          id={panelIds['sign-in']}
          aria-labelledby={tabIds['sign-in']}
          hidden={activeTab !== 'sign-in'}
        >
          <SignInForm />
        </div>
      </div>
    </section>
  )
}
