/*
 * Client portal protection (Vercel Routing Middleware).
 *
 * Every request under /portal/ passes through here before any file is served.
 *   POST /portal/login             -> the one sign-in form for everyone (username + password).
 *                                     A team username goes to /portal/team; a client's goes to /portal/<client>.
 *   GET  /portal/<client>          -> page, if the visitor has a valid cookie for <client>;
 *                                     otherwise a redirect to /portal-login?c=<client>
 *   POST /portal/<client>/login    -> checks the password, sets the cookie, redirects to the page
 *   GET  /portal/<client>/logout   -> clears the cookie
 *
 * Team pages (Jane, Estelle and Alan only):
 *   GET  /portal/team              -> team home: every client, the process, the supplier directory
 *   GET  /portal/team/<client>     -> our private page for that client (checklists, notes, contacts)
 *   POST /portal/team/login        -> checks a team username and password, sets the team cookie
 *   GET  /portal/team/logout       -> clears the team cookie
 * Each of us signs in with a username and password. A team login is the entry "team-<username>"
 * in PORTAL_CLIENTS (e.g. "team-jane"); removing an entry locks out only that person.
 * A team cookie also opens every client's and partner's own page, so we can see exactly what they see.
 *
 * Partner pages (estate agents, removals firms, hotels, advisers who introduce clients):
 *   GET  /portal/partners/<name>         -> that partner's page; a partner login is "partner-<name>" in PORTAL_CLIENTS
 *   GET  /portal/partners/<name>/logout  -> clears the partner cookie
 * Partners sign in on the same /portal-login page; their username is <name>.
 * A client cookie never opens a team page.
 *
 * Settings (Vercel project > Settings > Environment Variables, never in this repo):
 *   PORTAL_SECRET   long random string used to sign the login cookie
 *   PORTAL_CLIENTS  JSON: {"<client>": "<salt>:<pbkdf2 hash>", ...}
 *                   Make an entry with:  node scripts/portal-hash.mjs <client> '<password>'
 *
 * Removing a client from PORTAL_CLIENTS (or changing their password) locks them out at once.
 *
 * Page content from the Google Sheet (optional):
 *   PORTAL_SHEET_URL    the Apps Script web app URL of the "Vive Libre client portal" sheet (scripts/portal-sheet.gs)
 *   PORTAL_SHEET_TOKEN  the token set at the top of that script
 * With both set, /portal/<client>, /portal/partners/<name> and /portal/team/<client> show the templates in
 * /portal-app, which load their content from <page>/data. This middleware checks the login, then asks the
 * sheet for only what that person may see. /portal/team/data feeds the live tables on the team home page,
 * and POST /portal/partners/<name>/introduce adds a partner's introduction to the sheet.
 * Without them, the static files in /portal are served as before.
 */

export const config = { matcher: ['/portal', '/portal/:path*'] };

const COOKIE_DAYS = 14;
const ITERATIONS = 100000;
const enc = new TextEncoder();

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256);
  return b64url(bits);
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(value)));
}

function clients() {
  try { return JSON.parse(process.env.PORTAL_CLIENTS || '{}'); } catch { return {}; }
}

function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

function redirect(location, cookie) {
  const headers = { Location: location, 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(null, { status: 303, headers });
}

function cookieName(client) { return `vl_portal_${client}`; }

async function validCookie(request, name, who, stored, secret) {
  const cookie = getCookie(request, name);
  if (!cookie || !stored) return false;
  const [expires, sig] = cookie.split('.');
  const hash = String(stored).split(':')[1];
  return Number(expires) > Date.now() / 1000 && safeEqual(sig, await sign(`${who}.${expires}.${hash}`, secret));
}

async function login(request, who, stored, secret, name, path, back, given) {
  if (request.method !== 'POST') return redirect(back);
  let password = given || '';
  if (given === undefined) {
    try { password = String((await request.formData()).get('password') || ''); } catch { /* empty */ }
  }
  const [salt, hash] = String(stored).split(':');
  const ok = password && salt && hash && safeEqual(await pbkdf2(password, salt), hash);
  if (!ok) return redirect(back + '&e=1');
  const expires = Math.floor(Date.now() / 1000) + COOKIE_DAYS * 86400;
  // The signature covers the stored hash, so changing a password signs everyone out.
  const value = `${expires}.${await sign(`${who}.${expires}.${hash}`, secret)}`;
  return redirect(path, `${name}=${value}; Path=${path === '/portal/team' ? '/portal' : path}; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`);
}

// Team members: every "team-<username>" entry.
function teamMembers(known) {
  return Object.keys(known).filter((k) => /^team-[a-z0-9-]{2,30}$/.test(k));
}

async function teamLogin(request, known, secret) {
  const back = '/portal-login?c=team';
  if (request.method !== 'POST') return redirect(back);
  let password = '';
  let username = '';
  try {
    const form = await request.formData();
    password = String(form.get('password') || '');
    username = String(form.get('username') || '').trim().toLowerCase();
  } catch { /* empty */ }
  const member = `team-${username}`;
  if (!password || !teamMembers(known).includes(member)) return redirect(back + '&e=1');
  {
    const [salt, hash] = String(known[member]).split(':');
    if (salt && hash && safeEqual(await pbkdf2(password, salt), hash)) {
      const expires = Math.floor(Date.now() / 1000) + COOKIE_DAYS * 86400;
      const value = `${expires}.${member}.${await sign(`team.${member}.${expires}.${hash}`, secret)}`;
      return redirect('/portal/team', `${TEAM_COOKIE}=${value}; Path=/portal; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`);
    }
  }
  return redirect(back + '&e=1');
}

// The cookie names the member who signed in, so removing or changing that member's entry signs only them out.
async function validTeamCookie(request, known, secret) {
  const cookie = getCookie(request, TEAM_COOKIE);
  if (!cookie) return false;
  const [expires, member, sig] = cookie.split('.');
  if (!member || !teamMembers(known).includes(member)) return false;
  const hash = String(known[member]).split(':')[1];
  return Number(expires) > Date.now() / 1000 && safeEqual(sig, await sign(`team.${member}.${expires}.${hash}`, secret));
}

// One sign-in for everyone: a team username opens the team area, a client username opens that client's page.
async function anyLogin(request, known, secret) {
  const back = '/portal-login';
  if (request.method !== 'POST') return redirect(back);
  let password = '';
  let username = '';
  try {
    const form = await request.formData();
    password = String(form.get('password') || '');
    username = String(form.get('username') || '').trim().toLowerCase();
  } catch { /* empty */ }
  const fail = redirect(back + '?e=1' + (username && /^[a-z0-9-]{2,40}$/.test(username) ? `&c=${encodeURIComponent(username)}` : ''));
  if (!password || !/^[a-z0-9-]{2,40}$/.test(username) || username.startsWith('team-') || username.startsWith('partner-')) return fail;
  const member = `team-${username}`;
  if (teamMembers(known).includes(member)) {
    const [salt, hash] = String(known[member]).split(':');
    if (salt && hash && safeEqual(await pbkdf2(password, salt), hash)) {
      const expires = Math.floor(Date.now() / 1000) + COOKIE_DAYS * 86400;
      const value = `${expires}.${member}.${await sign(`team.${member}.${expires}.${hash}`, secret)}`;
      return redirect('/portal/team', `${TEAM_COOKIE}=${value}; Path=/portal; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`);
    }
    return fail;
  }
  const partner = `partner-${username}`;
  if (known[partner]) {
    const res = await login(request, partner, known[partner], secret, cookieName(partner), `/portal/partners/${username}`, back + '?x=1', password);
    return res.headers.get('Location').startsWith('/portal/') ? res : fail;
  }
  if (RESERVED.includes(username) || username.startsWith('partner-') || !known[username]) return fail;
  const res = await login(request, username, known[username], secret, cookieName(username), `/portal/${username}`, back + '?x=1', password);
  return res.headers.get('Location').startsWith('/portal/') ? res : fail;
}


// ---------- pages filled in from the Google Sheet ----------
// When PORTAL_SHEET_URL and PORTAL_SHEET_TOKEN are set, client, partner and team-client pages are drawn
// from the "Vive Libre client portal" sheet (through its Apps Script web app). Without them, the static
// files in /portal are served exactly as before.
function sheetOn() { return Boolean(process.env.PORTAL_SHEET_URL && process.env.PORTAL_SHEET_TOKEN); }

async function sheet(params, form) {
  const u = new URL(process.env.PORTAL_SHEET_URL);
  const opts = { redirect: 'follow', signal: AbortSignal.timeout(15000) };
  if (form) {
    const body = new URLSearchParams({ token: process.env.PORTAL_SHEET_TOKEN, ...params, ...form });
    opts.method = 'POST';
    opts.body = body.toString();
    opts.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  } else {
    u.searchParams.set('token', process.env.PORTAL_SHEET_TOKEN);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  }
  try {
    const res = await fetch(u, opts);
    return JSON.parse(await res.text());
  } catch {
    return { error: 'unavailable' };
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

async function data(view, id, viewer) {
  if (!sheetOn()) return json({ error: 'not_configured' }, 404);
  const d = await sheet({ view, id });
  if (d && !d.error) d.viewer = viewer;
  return json(d || { error: 'unavailable' }, d && d.error === 'denied' ? 502 : 200);
}

// Show a page template from /portal-app (outside this middleware) at the requested address.
function page(request, name) {
  return new Response(null, { headers: { 'x-middleware-rewrite': new URL(`/portal-app/${name}`, request.url).toString() } });
}

async function introduce(request, who) {
  if (request.method !== 'POST' || !sheetOn()) return redirect(`/portal/partners/${who}#introduce`);
  let form;
  try { form = await request.formData(); } catch { return redirect(`/portal/partners/${who}?sent=0#introduce`); }
  const get = (k, n) => String(form.get(k) || '').trim().slice(0, n);
  if (!get('client_name', 120) || !get('contact', 200) || get('agreed', 3) !== 'yes') return redirect(`/portal/partners/${who}?sent=0#introduce`);
  const res = await sheet({ action: 'introduce' }, {
    partner: who, client_name: get('client_name', 120), area: get('area', 120), contact: get('contact', 200),
    notes: get('notes', 1000), share: get('share', 3) === 'yes' ? 'yes' : 'no',
  });
  return redirect(`/portal/partners/${who}?sent=${res && res.ok ? 1 : 0}#introduce`);
}

const NEXT = () => new Response(null, { headers: { 'x-middleware-next': '1' } });
const TEAM = 'team';
const PARTNERS = 'partners';
const RESERVED = [TEAM, PARTNERS, 'login', 'data', 'logout', 'introduce'];
const TEAM_COOKIE = 'vl_portal_team';

export default async function middleware(request) {
  const url = new URL(request.url);
  const parts = url.pathname.replace(/\.html$/, '').split('/').filter(Boolean); // ['portal', client, action?]
  const client = (parts[1] || '').toLowerCase();
  const action = parts[2] || '';
  const secret = process.env.PORTAL_SECRET;
  const known = clients();

  // The shared sign-in form.
  if (client === 'login' && !action) {
    if (!secret) return redirect('/portal-login?e=1');
    return anyLogin(request, known, secret);
  }

  // Team area: /portal/team and /portal/team/<client>, behind each person's team login.
  if (client === TEAM) {
    if (!secret || teamMembers(known).length === 0) return redirect('/portal-login');
    if (action === 'logout') {
      return redirect('/portal-login?out=1', `${TEAM_COOKIE}=; Path=/portal; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    }
    if (action === 'login') return teamLogin(request, known, secret);
    if (!(await validTeamCookie(request, known, secret))) {
      return /\/data$/.test(url.pathname) ? json({ error: 'signed_out' }, 401) : redirect('/portal-login');
    }
    if (action === 'data') return data('team', '', 'team');
    const sub = parts[3] || '';
    if (action && /^[a-z0-9-]{2,40}$/.test(action) && sheetOn()) {
      if (sub === 'data') return data('teamclient', action, 'team');
      if (!sub) return page(request, 'team-client');
    }
    return NEXT();
  }

  // Partner pages: /portal/partners/<name>, behind that partner's login (or the team login).
  if (client === PARTNERS) {
    const who = (parts[2] || '').toLowerCase();
    const sub = parts[3] || '';
    const entry = `partner-${who}`;
    if (!secret || !/^[a-z0-9-]{2,40}$/.test(who) || !known[entry]) return redirect('/portal-login');
    const name = cookieName(entry);
    const path = `/portal/partners/${who}`;
    if (sub === 'logout') return redirect('/portal-login?out=1', `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    let viewer = '';
    if (await validCookie(request, name, entry, known[entry], secret)) viewer = 'partner';
    else if (await validTeamCookie(request, known, secret)) viewer = 'team';
    if (!viewer) return sub === 'data' ? json({ error: 'signed_out' }, 401) : redirect(`/portal-login?c=${encodeURIComponent(who)}`);
    if (sub === 'data') return data('partner', who, viewer);
    if (sub === 'introduce') return introduce(request, who);
    if (!sub && sheetOn()) return page(request, 'partner');
    return NEXT();
  }

  // No client named, unknown client, or portal not configured: send to the login page.
  if (!client || !/^[a-z0-9-]{2,40}$/.test(client) || client.startsWith('team-') || client.startsWith('partner-') || client === 'login' || !secret || !known[client]) {
    if (action === 'login') return redirect(`/portal-login?c=${encodeURIComponent(client)}&e=1`);
    return redirect('/portal-login' + (client ? `?c=${encodeURIComponent(client)}` : ''));
  }

  const name = cookieName(client);
  const path = `/portal/${client}`;

  if (action === 'logout') {
    return redirect(`/portal-login?c=${client}&out=1`, `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  }

  if (action === 'login') return login(request, client, known[client], secret, name, path, `/portal-login?c=${client}`);

  // Any other page or file for this client: needs their cookie, or the team cookie.
  let viewer = '';
  if (await validCookie(request, name, client, known[client], secret)) viewer = 'client';
  else if (await validTeamCookie(request, known, secret)) viewer = 'team';
  if (!viewer) return action === 'data' ? json({ error: 'signed_out' }, 401) : redirect(`/portal-login?c=${client}`);
  if (action === 'data') return data('client', client, viewer);
  if (!action && sheetOn()) return page(request, 'client');
  return NEXT();
}
