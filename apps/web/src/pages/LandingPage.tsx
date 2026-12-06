import { Link } from '~/lib/router'
import { demoClient, useDemoStatus, type DemoClient } from '~features/demo'

type Props = {
  client?: DemoClient
}

/**
 * The signed-out front door. On a demo instance the registration path is closed on
 * the server, so the page stops advertising it: the same `/demo/status` answer that
 * keeps the panel away turns the call to action into the sign-in the visitor can
 * actually use.
 */
export const LandingPage = ({ client = demoClient }: Props = {}) => {
  const { status } = useDemoStatus(client)
  const demo = status !== null

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-semibold">Une ardoise partagée pour les comptes d’un Groupe</h2>
      <div className="space-y-3 text-dim">
        <p>
          Chacun note ses Dépenses, Services et Règlements. Ardoise en déduit le Solde de chaque
          membre — personne ne les tape : ils découlent de ce que le Groupe enregistre.
        </p>
        <p>
          {demo
            ? 'Instance de démonstration : l’inscription est fermée, la page de connexion entre en un clic.'
            : 'Créer un compte et un premier Groupe est gratuit : aucune invitation n’est nécessaire.'}
        </p>
      </div>
      <Link
        to="/session"
        className="inline-flex h-11 items-center justify-center rounded-lg bg-accent px-4 font-semibold text-on-accent hover:bg-accent/90"
      >
        {demo ? 'Entrer dans la démo' : 'Créer un compte'}
      </Link>
      <Link
        to="/about"
        className="inline-flex h-11 items-center rounded-md px-3 text-sm font-medium text-dim hover:text-foreground"
      >
        À propos
      </Link>
    </section>
  )
}
