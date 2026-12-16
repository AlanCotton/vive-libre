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
- Each of us has a username and password. A team login is the entry `team-<username>` in `PORTAL_CLIENTS`:
  `node scripts/portal-hash.mjs team-jane '<password>'`. Add it alongside the clients and redeploy.
  Everyone, team and clients, signs in at `/portal-login` with a username and password. A team username (jane, estelle, alan) opens `/portal/team`; a client username opens that client's page.
  Current usernames: `jane`, `estelle`, `alan`. Remove an entry to lock that person out.
- Signed in as the team, you can also open every client's own page. A client's password never opens a team page.
- `team`, `partners`, `login` and names starting `team-` or `partner-` are reserved: don't use them for clients.
- Partners (estate agents, removals firms, hotels, advisers) sign in on the same `/portal-login` page and land on
  `/portal/partners/<name>`. A partner login is the entry `partner-<name>`: `node scripts/portal-hash.mjs partner-<name> '<password>'`.
  Copy `portal/partners/samplepartner.html` to `portal/partners/<name>.html` for each partner. Their username is `<name>`.
- Every username must be unique across clients and partners: a partner and a client can't share one.
- The example partner page is `/portal/partners/samplepartner` (username `samplepartner`).
- The team home also has agent registrations (12 months each), referral fees and "How we work" (discovery calls, ID checks, fees,
  service levels). Each client's team page has a Fees and agents section and a contact log: add a line after every conversation.

## Remove a client or reset a password
Remove or replace their entry in `PORTAL_CLIENTS` and redeploy. Changing a password signs them out everywhere.

## Rules
- Never put passports, proof of funds or other ID documents on a portal page. Link to the client's private Drive folder instead.
- `PORTAL_SECRET` (a long random string) signs the login cookie. Changing it signs everyone out.
- Pages under `/portal/` are excluded from search engines and never cached.
