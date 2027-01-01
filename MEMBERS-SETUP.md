# USEC Vesper members area
The public GitHub Pages files contain no private events, attendance, passwords, or admin credentials. The portal is disabled until a Firebase web config is supplied.
## Activate on the free Spark plan
1. Create a Firebase project without Google Analytics or a linked billing account.
2. Register a Web app. Copy its public config object into firebase-config.js (no service-account key).
3. Enable Authentication > Email/Password; add usecvesper.github.io as an authorized domain.
4. Create a single Cloud Firestore database in an EU location, in production mode. Publish the exact firestore.rules from this branch in Rules; never use test mode.
5. The first team administrator registers from the portal, verifies email and requests access. In Firestore console, find the corresponding members/{UID} document, verify ownership, then set role to admin and status to approved. Never provide a public bootstrap mechanism. All later requests are managed inside the portal; compare request IDs with known team members via an existing trusted team channel.
6. Before announcing the members area, test signed-out denial, pending-account denial, approved access, non-admin edit denial, RSVP ownership, deadline denial, revocation and admin approval. Never commit actual personal, event or attendance data.
7. Deploy this branch into main only when setup and security validation are complete. If using Firebase CLI, specify the project explicitly and deploy only Firestore rules (firebase deploy --only firestore:rules --project PROJECT_ID).
## Notes
The date and deadline are entered using the device's timezone and displayed in Europe/Lisbon. Use a Portugal-time device for entry. Account approval is not automatic. Admins can cancel events and revoke ordinary member access; no user can self-promote. Cancelled or past events remain in history.
No Cloud Functions, storage, SMS, billing account or paid features are required. If a free quota is exhausted, functionality may pause rather than charge. No offline or local storage substitute is used for private records. 
