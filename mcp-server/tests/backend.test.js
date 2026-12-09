import { describe, expect, it, vi } from 'vitest';
import { NapakaBackenda, ustvariBackend } from '../src/backend.js';
import { preberiNastavitve } from '../src/nastavitve.js';
import { AGENT, URL_BACKENDA, json, lazniBackend } from './pomocniki.js';

const backend = (fetch, ostalo = {}) =>
  ustvariBackend({ url: URL_BACKENDA, ...AGENT, fetch, ...ostalo });

describe('prijava agenta (ADR-0008)', () => {
  it('se prijavi ob prvem klicu in nato pošilja piškotek', async () => {
    const fetch = lazniBackend({ 'GET /api/kategorije': () => [200, []] });
    const b = backend(fetch);

    await b.klic('/api/kategorije');
    await b.klic('/api/kategorije');

    const poti = fetch.mock.calls.map(([url]) => new URL(url).pathname);
    expect(poti).toEqual(['/api/auth/prijava', '/api/kategorije', '/api/kategorije']);
    expect(fetch.mock.calls[1][1].headers.Cookie).toBe('zeton=veljaven');
  });

  it('ob 401 (potekla seja) se enkrat znova prijavi in ponovi klic', async () => {
    let prvic = true;
    const fetch = lazniBackend({
      'GET /api/kategorije': () => {
        if (prvic) {
          prvic = false;
          return [401, { sporocilo: 'Seja je potekla. Prijavite se znova.' }];
        }
        return [200, [{ id: 1 }]];
      },
    });

    expect(await backend(fetch).klic('/api/kategorije')).toEqual([{ id: 1 }]);
    const prijave = fetch.mock.calls.filter(([url]) => url.endsWith('/api/auth/prijava'));
    expect(prijave).toHaveLength(2);
  });

  it('napačno geslo: jasna napaka z imenom spremenljivk', async () => {
    const fetch = lazniBackend();
    const b = ustvariBackend({ url: URL_BACKENDA, email: AGENT.email, geslo: 'napacno', fetch });
    await expect(b.klic('/api/kategorije')).rejects.toThrow(/RENTAJ_AGENT_GESLO/);
  });

  it('račun brez vloge TEHNIK ni sprejet', async () => {
    const fetch = lazniBackend({}, { vloga: 'ADMIN' });
    await expect(backend(fetch).klic('/api/kategorije')).rejects.toThrow(
      'ima vlogo ADMIN, MCP strežnik pa potrebuje vlogo TEHNIK',
    );
  });

  it('nedosegljiv backend: napaka s statusom 0 in namigom', async () => {
    const fetch = vi.fn(async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    });
    const napaka = await backend(fetch)
      .klic('/api/kategorije')
      .catch((e) => e);
    expect(napaka).toBeInstanceOf(NapakaBackenda);
    expect(napaka.status).toBe(0);
    expect(napaka.message).toMatch(/ECONNREFUSED.*docker compose up -d/);
  });

  it('odgovor brez JSON: splošno sporočilo s statusom', async () => {
    const fetch = lazniBackend({
      'GET /api/kategorije': () => new Response('Bad Gateway', { status: 502 }),
    });
    await expect(backend(fetch).klic('/api/kategorije')).rejects.toThrow('HTTP 502');
  });

  it('telo se pošlje kot JSON', async () => {
    let telo;
    const fetch = lazniBackend({ 'PATCH /api/x': ({ telo: t }) => ((telo = t), json(204)) });
    await backend(fetch).klic('/api/x', { metoda: 'PATCH', telo: { a: 1 } });
    expect(telo).toEqual({ a: 1 });
  });
});

describe('nastavitve iz okolja', () => {
  it('privzeti naslov backenda in odstranjena končna poševnica', () => {
    expect(
      preberiNastavitve({ RENTAJ_AGENT_EMAIL: 'agent@rentaj.test', RENTAJ_AGENT_GESLO: 'x' }).url,
    ).toBe('http://localhost:3000');
    expect(
      preberiNastavitve({
        RENTAJ_API_URL: 'https://rentaj.example/',
        RENTAJ_AGENT_EMAIL: 'agent@rentaj.test',
        RENTAJ_AGENT_GESLO: 'x',
      }).url,
    ).toBe('https://rentaj.example');
  });

  it('manjkajoče poverilnice: napaka našteje vse spremenljivke', () => {
    expect(() => preberiNastavitve({})).toThrow(/RENTAJ_AGENT_EMAIL[\s\S]*RENTAJ_AGENT_GESLO/);
  });
});
