// Pomožne funkcije za teste: lažni backend (fetch) in MCP odjemalec, povezan s strežnikom
// v pomnilniku (InMemoryTransport) – testi gredo skozi pravi protokol MCP.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { vi } from 'vitest';
import { ustvariBackend } from '../src/backend.js';
import { ustvariStreznik } from '../src/streznik.js';

export const URL_BACKENDA = 'http://backend.test';
export const AGENT = { email: 'agent@rentaj.test', geslo: 'agentovo-geslo' };
const PISKOTEK = 'zeton=veljaven';

export const json = (status, telo) =>
  new Response(telo === undefined ? null : JSON.stringify(telo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Lažni backend. poti: { 'GET /api/rezervacije': ({ telo, iskalni, glave }) => [status, telo] }.
// Prijava agenta je vgrajena (vloga po meri); zahteva brez piškotka vrne 401 kot pravi backend.
export function lazniBackend(poti = {}, { vloga = 'TEHNIK' } = {}) {
  const fetch = vi.fn(async (url, { method = 'GET', headers = {}, body } = {}) => {
    const { pathname, searchParams } = new URL(url);
    const telo = body ? JSON.parse(body) : undefined;

    if (method === 'POST' && pathname === '/api/auth/prijava') {
      if (telo.email !== AGENT.email || telo.geslo !== AGENT.geslo) {
        return json(401, { sporocilo: 'Napačen e-poštni naslov ali geslo' });
      }
      const odgovor = json(200, { id: 99, email: telo.email, vloga });
      odgovor.headers.append('Set-Cookie', `${PISKOTEK}; Path=/; HttpOnly`);
      return odgovor;
    }
    if (headers.Cookie !== PISKOTEK) return json(401, { sporocilo: 'Prijava je obvezna.' });

    const obdelava = poti[`${method} ${pathname}`];
    if (!obdelava) return json(404, { sporocilo: 'Pot ne obstaja.' });
    const rezultat = await obdelava({ telo, iskalni: searchParams, glave: headers });
    return rezultat instanceof Response ? rezultat : json(...rezultat);
  });
  return fetch;
}

// Poveže MCP odjemalca s strežnikom, ki kliče lažni backend. Vrne { odjemalec, fetch }.
export async function povezi(poti, moznosti) {
  const fetch = lazniBackend(poti, moznosti);
  const backend = ustvariBackend({ url: URL_BACKENDA, ...AGENT, fetch });
  const [zaOdjemalca, zaStreznik] = InMemoryTransport.createLinkedPair();
  const odjemalec = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([ustvariStreznik(backend).connect(zaStreznik), odjemalec.connect(zaOdjemalca)]);
  return { odjemalec, fetch };
}

// Besedilo rezultata orodja; pri JSON odgovoru razčlenjen objekt.
export function vsebina(rezultat) {
  const besedilo = rezultat.content[0].text;
  try {
    return JSON.parse(besedilo);
  } catch {
    return besedilo;
  }
}

// Klici lažnega backenda brez prijave: ['PATCH /api/rezervacije/5/odobritev', …].
export const klici = (fetch) =>
  fetch.mock.calls
    .map(([url, { method = 'GET' } = {}]) => `${method} ${new URL(url).pathname}`)
    .filter((k) => !k.endsWith('/api/auth/prijava'));

export const kos = (id, naziv, inv) => ({ id, naziv, inventarnaStevilka: inv });

export const rezervacija = (id, ostalo = {}) => ({
  id,
  status: 'ODDANA',
  od: '2026-11-20',
  do: '2026-11-22',
  namen: 'Seminarska naloga',
  dolgorocna: false,
  uporabnik: { id: 3, ime: 'Ana', priimek: 'Novak', email: 'ana@rentaj.test', vloga: 'STUDENT' },
  kosi: [kos(1, 'Arduino Uno', 'A-001')],
  razlogZavrnitve: null,
  komentarTehnika: null,
  zamujena: false,
  dniZamude: 0,
  steviloZamud: 0,
  steviloNeporavnanihPoskodb: 0,
  ...ostalo,
});
