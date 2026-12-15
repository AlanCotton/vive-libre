// Make a PORTAL_CLIENTS entry for a client.
// Usage: node scripts/portal-hash.mjs <client> '<password>'
// Prints the JSON fragment to add to the PORTAL_CLIENTS environment variable in Vercel.
import { webcrypto as crypto } from 'node:crypto';

const [client, password] = process.argv.slice(2);
if (!client || !password || !/^[a-z0-9-]{2,40}$/.test(client)) {
  console.error("Usage: node scripts/portal-hash.mjs <client> '<password>'  (client: lower-case letters, digits, hyphens)");
  process.exit(1);
}
const enc = new TextEncoder();
const b64url = (b) => Buffer.from(b).toString('base64url');
const salt = b64url(crypto.getRandomValues(new Uint8Array(16)));
const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, key, 256);
console.log(JSON.stringify({ [client]: `${salt}:${b64url(bits)}` }));
