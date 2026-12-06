# Ardoise

The product: expenses, services and paybacks between friends, organised in groups.

## Language

All agent-authored text — commit subjects and bodies, PR titles, descriptions and bodies, issue titles and comments, close comments, review replies, code identifiers — is English, using `GLOSSARY.md` vocabulary; French is reserved for visible UI strings and conversation. The `_Avoid_` lists constrain identifiers and agent-authored English only — they do not govern visible UI strings, where a French word listed as `_Avoid_` (e.g. Dépense, Règlement, Solde, Invitation) may still be the correct copy (ADR 0007).

**Ardoise**:
The product. Not a domain object.
_Avoid_: app, tool, platform, expense report, notes de frais

**Group**:
A named set of members who keep one slate together. Bob's friends and his coworkers are two Groups.
_Avoid_: groupe, ardoise, soirée, compte, sujet, événement, event

**User**:
A person with a session. They can sit in several Groups.
_Avoid_: compte, account, personne

**Member**:
A User as they sit in a Group.
_Avoid_: membre, user (when you mean the seat), pote, siège

**Invite**:
A stable secret link that makes a User a Member of the Group. Any Member copies it.
_Avoid_: invitation, ami, annuaire, graphe, directory, friend

**Expense**:
An amount of money that actually left someone's pocket, paid by a Member, split into Parts among Participants. Label and day required.
_Avoid_: dépense, note de frais, IOU, debt, événement, event

**Service**:
A value in cents granted to a Member for an act (time, skill), not for money spent. Same Parts as an Expense. Label and day required.
_Avoid_: dépense, expense (when you mean this), événement, barter

**Participant**:
A Member included in the split of an Expense or a Service. Not necessarily every Member of the Group.
_Avoid_: member (when talking about an Expense or a Service)

**Amount**:
A sum of money in whole cents. Never a decimal. Unit of the slate, including for a Service.
_Avoid_: montant, float, euros (as stored unit)

**Payer**:
The Member who spent the money of an Expense. Not necessarily a Participant.
_Avoid_: payeur, acheteur, buyer

**Provider**:
The Member a Service is granted to. Not necessarily a Participant.
_Avoid_: prestataire, payer, vendeur, seller

**Part**:
The portion of the Amount given to a Participant. Always an equal split; leftover cents go to the Payer or the Provider.
_Avoid_: quote, percentage, part perso, share, split (as the object name)

**Balance**:
A Member's derived net position in a Group. Positive: the Group owes them. Negative: they owe the Group. Never typed in. Does not cross another Group.
_Avoid_: solde, debt, dette, solde global, global balance

**Payback**:
A transfer from one Member to another that reduces what is owed. Real money changing hands. Its Amount is capped by the Balances it cancels: it cannot overpay the Debtor's debit nor the Creditor's credit.
_Avoid_: règlement, settlement, repayment, payment, transfert, remboursement, paiement

**Slate**:
The whole of a Group's Expenses, Services, Paybacks and the Balances they derive, read together. A Member sees a Slate; nobody types one in. It is what a screen shows and a write refreshes.
_Avoid_: board, dashboard, tableau, ardoise (the product name)

**Demo account**:
A User created for the demo, and the only kind of identity a visitor may switch to. An account a visitor created is never one.
_Avoid_: demo user, test user, fake account, compte de démo

**Demo Group**:
A Group a Demo account created. Its whole Slate belongs to the demo and a Reset erases it, whatever wrote into it.
_Avoid_: groupe de démo, sample group, groupe de test

**Reset**:
Restoring the demo dataset and erasing every Demo Group. Real Groups and real Users survive it.
_Avoid_: réinitialisation, wipe, re-seed, seed (when you mean the act of restoring)

**Demo instance**:
An instance running with `DEMO_MODE` on. It is a property of the container, not of the contents: it seeds the demo dataset while the database is empty, publishes the demo account, and closes registration and the password change. Turned off, the app is the one it has always been.
_Avoid_: demo build, demo deployment, sandbox, staging
