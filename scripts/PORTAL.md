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

## Remove a client or reset a password
Remove or replace their entry in `PORTAL_CLIENTS` and redeploy. Changing a password signs them out everywhere.

## Rules
- Never put passports, proof of funds or other ID documents on a portal page. Link to the client's private Drive folder instead.
- `PORTAL_SECRET` (a long random string) signs the login cookie. Changing it signs everyone out.
- Pages under `/portal/` are excluded from search engines and never cached.
