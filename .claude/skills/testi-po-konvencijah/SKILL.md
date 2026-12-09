---
name: testi-po-konvencijah
description: Konvencije za pisanje testov v Rentaj.me – backend (Vitest + Supertest na ločeni testni bazi, pomožne funkcije iz tests/pomocniki.js, fiksen čas) in frontend (Vitest + Testing Library, izris cele aplikacije z izrisi() in lažnim backendom). Uporabi vsakič, ko dodajaš ali spreminjaš test, implementiraš kriterij sprejemljivosti zgodbe US-xx ali popravljaš napako (najprej test, ki napako pokaže).
---

# Testi po konvencijah projekta

## Splošno

- En kriterij sprejemljivosti → vsaj en test. `describe` navede zgodbo: `describe('preklic rezervacije (US-13)', …)`.
- Ime testa je stavek o obnašanju v slovenščini: `it('tuja rezervacija vrne 403 in se ne spremeni', …)`.
- Testi so neodvisni: nobenega stanja med testi, podatke ustvari vsak test sam (`beforeEach`).
- Ne spreminjaj obstoječih testov, da bi »šli skozi«. Če test zastari zaradi nove zgodbe
  (npr. »gumba Prekliči ni«), ga nadomesti s testom novega obnašanja in to omeni.

## Backend (`backend/tests/*.test.js`)

Baza se pred vsakim testom izprazni (`tests/setup.js`), teče na `<baza>_test`.

```js
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { terminIzDatumov } from '../src/utils/datumi.js';
import { api, ustvariKos, ustvariRezervacijo, ustvariUporabnika } from './pomocniki.js';

// Fiksen »danes« (10. 11. 2026), da so termini stabilni.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });   // samo Date – sicer obvisijo Prisma in Supertest
  vi.setSystemTime(new Date('2026-11-10T09:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const preklici = (id, piskotek) =>
  api().patch(`/api/rezervacije/${id}/preklic`).set('Cookie', piskotek);
```

Pomočniki (`tests/pomocniki.js`):

| Funkcija | Vrne |
|---|---|
| `ustvariUporabnika({ vloga, aktiven })` | `{ uporabnik, geslo, piskotek }` – `piskotek` daj v `.set('Cookie', …)` |
| `ustvariKos({ status, kategorijaId, … })` | kos opreme (in kategorijo) |
| `ustvariRezervacijo({ uporabnikId, kosi, status, ...terminIzDatumov(od, do) })` | rezervacija s `postavke` |
| `ustvariPravila()` | privzeta pravila izposoje (potrebna za oddajo) |

Preveri **odgovor in bazo**:

```js
const odgovor = await preklici(r.id, student.piskotek);
expect(odgovor.status).toBe(200);
expect(odgovor.body).toMatchObject({ id: r.id, status: 'PREKLICANA' });
expect((await prisma.rezervacija.findUnique({ where: { id: r.id } })).status).toBe('PREKLICANA');
```

Za vloge uporabi zanko `for (const vloga of [...])` ali `it.each`. Pri napakah preveri tudi
`odgovor.body.sporocilo` (vsebino, ki jo vidi uporabnik).

Zagon: `npm test` (baza v Compose). Ena datoteka: `npx vitest run tests/preklic.test.js`.

## Frontend (`frontend/tests/*.test.jsx`)

Testiraj stran kot uporabnik: izriši celo aplikacijo na poti, odgovore API-ja podaj z lažnim
backendom, iskanje elementov po vlogi in dostopnem imenu (`getByRole('button', { name: … })`).

```js
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { izrisi } from './pomocniki.jsx';

const { fetch } = izrisi('/moje-izposoje', {
  vloga: 'STUDENT',
  api: {
    'GET /api/rezervacije/moje': () => [200, seznam],
    'PATCH /api/rezervacije/:id/preklic': ({ parametri }) => [200, { id: Number(parametri.id), status: 'PREKLICANA' }],
  },
});
const uporabnik = userEvent.setup();
await uporabnik.click(await screen.findByRole('button', { name: 'Prekliči' }));
```

- Ključ v `api` je `'METODA /pot/:param'`; obdelava dobi `{ telo, iskalni, parametri }` in vrne
  `[status, telo]`.
- Klic preveri prek vrnjenega `fetch` (vi.fn): `expect(fetch).toHaveBeenCalledWith('/api/…', expect.objectContaining({ method: 'PATCH' }))`.
- Asinhrono: `findBy…` za čakanje na element, `waitFor` le, kadar ni elementa za čakanje.
- Napako API-ja simuliraj z `[409, { sporocilo: '…' }]` in preveri, da se sporočilo prikaže.
- Dostopnost: pogovorno okno iskati z `getByRole('dialog')`, obvestila z `role="alert"`/`status`.
- `Tabela` izriše tabelo in kartice za ozke zaslone hkrati (skrite le s CSS, ki ga jsdom ne
  uporabi), zato je vsak gumb ali povezava v vrstici v DOM-u dvakrat (»Found multiple elements«).
  Iskanje omeji na tabelo: `within(screen.getByRole('table', { name: '…' })).getByRole('button', …)`.

Zagon: `cd frontend && npm test`. Ena datoteka: `npx vitest run tests/mojeIzposoje.test.jsx`.
Če se na gostitelju worker ne zažene ali testi padajo na časovni omejitvi:
`docker compose exec frontend npx vitest run --maxWorkers=2 --testTimeout=30000`.

Preveri, da nov test **pade brez spremembe** (npr. začasno vrni datoteko z
`git show HEAD:<pot> > <pot>`, poženi, nato obnovi) – sicer test ne preverja ničesar.

## Končano

`npm run lint && npm run format:check && npm test` v vsakem spremenjenem delu je zeleno.
