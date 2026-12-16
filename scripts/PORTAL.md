# Client portal

Each client has a private page at `vivelibrespain.com/portal/<client>`, protected by its own password.
`middleware.js` checks the password before any file under `/portal/` is served.

## Add a client
1. Copy `portal/sample.html` to `portal/<client>.html` (lower-case letters, digits and hyphens, e.g. `portal/smith.html`) and fill it in.
2. Make a password: at least four random words plus a number.
3. Run `node scripts/portal-hash.mjs <client> '<password>'` and add the output to the `PORTAL_CLIENTS`
   environment variable in Vercel (Settings > Environment Variables), e.g.
   `{"smith":"…","jones":"…"}`. Redeploy so the change takes effect.
4. Send the client the link and password separately (e.g. link by email, password by WhatsApp).

## Team pages (Jane, Estelle and Alan only)
- `/portal/team` lists every client: lead, stage, next step, next key date and links. Add a row for each new client.
- `/portal/team/<client>` is our private page for that client: the 11-step checklist under the client's five stages,
  client record, discovery call notes, early purchase checks, purchase contacts, purchase checks and a notes log.
  Copy `portal/team/sample.html` to `portal/team/<client>.html` when you add a client.
- The team password is the `team` entry in `PORTAL_CLIENTS`. Make it with
  `node scripts/portal-hash.mjs team '<password>'`, add it alongside the clients and redeploy.
  Sign in at `/portal-login?c=team`.
- Signed in as the team, you can also open every client's own page. A client's password never opens a team page.
- Personal team logins: add an entry named `team-<name>` (e.g. `node scripts/portal-hash.mjs team-alan '<password>'`).
  It has the same access as the shared team password and can be removed on its own. Alan has one.
- `team` and names starting `team-` are reserved: don't use them for clients.
- The team home also has agent registrations (12 months each), referral fees and "How we work" (discovery calls, ID checks, fees,
  service levels). Each client's team page has a Fees and agents section and a contact log: add a line after every conversation.

## Remove a client or reset a password
Remove or replace their entry in `PORTAL_CLIENTS` and redeploy. Changing a password signs them out everywhere.

## Rules
- Never put passports, proof of funds or other ID documents on a portal page. Link to the client's private Drive folder instead.
- `PORTAL_SECRET` (a long random string) signs the login cookie. Changing it signs everyone out.
- Pages under `/portal/` are excluded from search engines and never cached.
