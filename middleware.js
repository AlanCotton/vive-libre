/*
 * Client portal protection (Vercel Routing Middleware).
 *
 * Every request under /portal/ passes through here before any file is served.
 *   GET  /portal/<client>          -> page, if the visitor has a valid cookie for <client>;
 *                                     otherwise a redirect to /portal-login?c=<client>
 *   POST /portal/<client>/login    -> checks the password, sets the cookie, redirects to the page
 *   GET  /portal/<client>/logout   -> clears the cookie
 *
 * Settings (Vercel project > Settings > Environment Variables, never in this repo):
 *   PORTAL_SECRET   long random string used to sign the login cookie
 *   PORTAL_CLIENTS  JSON: {"<client>": "<salt>:<pbkdf2 hash>", ...}
 *                   Make an entry with:  node scripts/portal-hash.mjs <client> '<password>'
 *
 * Removing a client from PORTAL_CLIENTS (or changing their password) locks them out at once.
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

export default async function middleware(request) {
  const url = new URL(request.url);
  const parts = url.pathname.replace(/\.html$/, '').split('/').filter(Boolean); // ['portal', client, action?]
  const client = (parts[1] || '').toLowerCase();
  const action = parts[2] || '';
  const secret = process.env.PORTAL_SECRET;
  const known = clients();

  // No client named, unknown client, or portal not configured: send to the login page.
  if (!client || !/^[a-z0-9-]{2,40}$/.test(client) || !secret || !known[client]) {
    if (action === 'login') return redirect(`/portal-login?c=${encodeURIComponent(client)}&e=1`);
    return redirect('/portal-login' + (client ? `?c=${encodeURIComponent(client)}` : ''));
  }

  const name = cookieName(client);
  const path = `/portal/${client}`;

  if (action === 'logout') {
    return redirect(`/portal-login?c=${client}&out=1`, `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  }

  if (action === 'login') {
    if (request.method !== 'POST') return redirect(`/portal-login?c=${client}`);
    let password = '';
    try { password = String((await request.formData()).get('password') || ''); } catch { /* empty */ }
    const [salt, hash] = String(known[client]).split(':');
    const ok = password && salt && hash && safeEqual(await pbkdf2(password, salt), hash);
    if (!ok) return redirect(`/portal-login?c=${client}&e=1`);
    const expires = Math.floor(Date.now() / 1000) + COOKIE_DAYS * 86400;
    // The signature covers the stored hash, so changing a password signs everyone out.
    const value = `${expires}.${await sign(`${client}.${expires}.${hash}`, secret)}`;
    return redirect(path, `${name}=${value}; Path=${path}; Max-Age=${COOKIE_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`);
  }

  // Any other page or file for this client: needs a valid cookie.
  const cookie = getCookie(request, name);
  if (cookie) {
    const [expires, sig] = cookie.split('.');
    const hash = String(known[client]).split(':')[1];
    if (Number(expires) > Date.now() / 1000 && safeEqual(sig, await sign(`${client}.${expires}.${hash}`, secret))) {
      return new Response(null, { headers: { 'x-middleware-next': '1' } });
    }
  }
  return redirect(`/portal-login?c=${client}`);
}
