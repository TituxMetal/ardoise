import { Link } from '~/lib/router'
import { demoClient, useDemoStatus, type DemoClient } from '~features/demo'

type Props = {
  client?: DemoClient
}

/**
 * The signed-out front door. On a demo instance the registration path is closed on
 * the server, so the page stops advertising it: the same `/demo/status` answer that
 * keeps the panel away turns the call to action into the sign-in the visitor can
 * actually use. Until that answer is in, the page offers neither: an instance whose
 * registration is closed must not be told to register while the answer is on its way.
 */
export const LandingPage = ({ client = demoClient }: Props = {}) => {
  const { read, registrationOpen } = useDemoStatus(client)
  const demo = read.kind === 'demo'

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-semibold">Une ardoise partagée pour les comptes d’un Groupe</h2>
      <div className="space-y-3 text-dim">
        <p>
          Chacun note ses Dépenses, Services et Règlements. Ardoise en déduit le Solde de chaque
          membre — personne ne les tape : ils découlent de ce que le Groupe enregistre.
        </p>
        {demo ? (
          <p>
            Instance de démonstration : l’inscription est fermée, la page de connexion entre en un
            clic.
          </p>
        ) : registrationOpen ? (
          <p>
            Créer un compte et un premier Groupe est gratuit : aucune invitation n’est nécessaire.
          </p>
        ) : null}
      </div>
      {demo ? (
        <Link
          to="/session"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-accent px-4 font-semibold text-on-accent hover:bg-accent/90"
        >
          Entrer dans la démo
        </Link>
      ) : registrationOpen ? (
        <Link
          to="/session"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-accent px-4 font-semibold text-on-accent hover:bg-accent/90"
        >
          Créer un compte
        </Link>
      ) : null}
      <Link
        to="/about"
        className="inline-flex h-11 items-center rounded-md px-3 text-sm font-medium text-dim hover:text-foreground"
      >
        À propos
      </Link>
    </section>
  )
}
