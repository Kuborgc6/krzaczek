import type { MiddlewareHandler } from 'hono';
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Konfiguracja } from './konfiguracja.ts';

const ODMOWA = 'Wejdź przez adres rodzinny i potwierdź swój mail.';

/** Drugi raz sprawdza podpis Cloudflare, żeby nikt nie wszedł bokiem z pominięciem Access. */
export function straznikAccess(a: Exclude<Konfiguracja['access'], 'brak'>, klucze?: JWTVerifyGetKey): MiddlewareHandler {
  if (!a) return (_, next) => next();
  const wystawca = `https://${a.zespol}.cloudflareaccess.com`;
  const zrodlo = klucze ?? createRemoteJWKSet(new URL(`${wystawca}/cdn-cgi/access/certs`));
  return async (c, next) => {
    const token = c.req.header('Cf-Access-Jwt-Assertion');
    try {
      if (!token) throw new Error('brak');
      await jwtVerify(token, zrodlo, { issuer: wystawca, audience: a.aud, algorithms: ['RS256'] });
    } catch (e) {
      // Kod błędu bez treści tokenu, żeby administrator wiedział, co poprawić.
      console.warn(`Cloudflare Access: odmowa (${(e as { code?: string }).code ?? 'brak podpisu'})`);
      return c.req.path.startsWith('/api/') ? c.json({ blad: ODMOWA }, 403) : c.text(ODMOWA, 403);
    }
    return next();
  };
}

/** Dopóki nie ma ustawień Cloudflare, każdy dostaje tylko listę braków. Zespół i AUD nie są tajne, widać je w adresie logowania. */
export function zamkniete(gramps: { odpowiada(): Promise<boolean> }): MiddlewareHandler {
  return async (c) => {
    let access = 'nie';
    const token = c.req.header('Cf-Access-Jwt-Assertion');
    if (token) {
      access = 'tak';
      try {
        const { iss, aud } = decodeJwt(token);
        access += `\n  zespół: ${iss?.replace(/^https:\/\/|\.cloudflareaccess\.com$/g, '')}\n  aplikacja: ${[aud].flat().join(', ')}`;
      } catch { /* pokazujemy tylko to, co da się odczytać */ }
    }
    return c.text(`Krzaczek działa, ale jest zamknięty, bo czeka na ustawienia.

Gramps: ${(await gramps.odpowiada()) ? 'połączony' : 'nie odpowiada'}
Cloudflare Access przed stroną: ${access}

Wyślij ten ekran osobie, która buduje Krzaczka.`, 503);
  };
}
