# USEC Vesper members area
The public GitHub Pages files contain no private events, attendance, passwords, or admin credentials. The portal is connected to the Spark project `usec-vesper-members` (Firestore in Madrid, `europe-southwest1`). Email/password authentication, the authorized GitHub Pages domain and an eight-character minimum password are configured. The published rules require verified email and member approval; guests and verified users without a membership document were denied in the Rules Playground.
## Activate on the free Spark plan
1. Create a Firebase project without Google Analytics or a linked billing account.
2. Register a Web app. Copy its public config object into firebase-config.js (no service-account key).
3. Enable Authentication > Email/Password; add usecvesper.github.io as an authorized domain.
4. Create a single Cloud Firestore database in an EU location, in production mode. Publish the exact firestore.rules from this branch in Rules; never use test mode.
5. The first team administrator registers from the portal, verifies email and requests access. In Firestore console, find the corresponding members/{UID} document, verify ownership, then set role to admin and status to approved. Never provide a public bootstrap mechanism. All later requests are managed inside the portal; verify the identity of the applicant through an existing trusted team channel before approving; the pending screen does not ask members to send an identifier.
6. Before announcing the members area, test signed-out denial, pending-account denial, approved access, non-admin edit denial, RSVP ownership, deadline denial, revocation and admin approval. Never commit actual personal, event or attendance data.
7. Deploy the site to GitHub Pages and complete the first administrator activation before sharing the portal with members. If using Firebase CLI, specify the project explicitly and deploy only Firestore rules (firebase deploy --only firestore:rules --project PROJECT_ID).
## Notes
The date and deadline are entered using the device's timezone and displayed in Europe/Lisbon. Use a Portugal-time device for entry. Account approval is not automatic. Admins can cancel events and revoke ordinary member access; no user can self-promote. Cancelled or past events remain in history.
No Cloud Functions, storage, SMS, billing account or paid features are required. If a free quota is exhausted, functionality may pause rather than charge. No offline or local storage substitute is used for private records. 

## Dados pessoais e inscrições externas

Os dados pessoais ficam em `memberDetails/{uid}` (nome real, nome e número da APD e NIF). Apenas o próprio membro aprovado pode editar os seus dados; o próprio membro e administradores aprovados podem consultar o registo. O NIF é opcional e, quando preenchido, deve ter nove dígitos. Os dados não são publicados na lista de presenças nem enviados automaticamente a formulários externos.

O campo `signupUrl` dos eventos é opcional e apresenta uma ligação para a inscrição oficial, separada do registo de presença da equipa.

A data de nascimento é opcional, guardada exclusivamente nos dados privados. Nos eventos com ligação oficial, a resposta `going-registered` (Vou e já me inscrevi) confirma a inscrição pelo próprio membro e conta no total de pessoas que vão; não envia uma inscrição ao organizador.

## Team hub
- `memberDetails.apdExpiry` stores an optional ISO date; the member sees a yellow renewal alert 1–30 days before expiry and red from the expiry day onwards, with a link to ADAM.
- When a member saves their profile, the day/month of a supplied birthday is shared with approved members; the profile explains this before saving. There is no separate checkbox. Previously private birthdays are not migrated automatically. Year, NIF and private details remain outside the approved-member roster. An admin correction to the birthday clears sharing until the member next saves their profile.
- Admin edits to another approved member are transactionally linked to a new immutable audit notice under `memberDetails/{uid}/changes/{id}`; the member alone can acknowledge it. Logs show field labels, admin callsign and time, not old identifiers. The rules must be deployed before the new client.
- Statistics count recorded responses for past active events, not verified attendance. The annual recap uses a reviewed aggregate snapshot in `annualRecaps/current` with the current year, publisher, and time; members can access it only during December and after publication. Admins may republish or withdraw it.
