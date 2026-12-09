# Načrt 002: Razrešitev poškodbe

Tehnični načrt za [spec.md](spec.md). Endpointa sta narejena po skillu `nova-api-tocka`, testi po
skillu `testi-po-konvencijah`.

## Povzetek

Nov vir `/api/poskodbe` z dvema endpointoma za tehnika: seznam zapisov o poškodbah s filtrom
`razresen` in dejanje `PATCH /:id/razresitev`. Logika je v novem servisu `services/poskodbe.js`.
Na frontendu nova stran *Poškodbe* z zavihkoma in potrditvenim oknom, po vzorcu strani
*Moje izposoje* (preklic, US-13). Shema baze se ne spremeni. Opozorila (US-11) že filtrirajo
`razresen = false`, zato Z6 ne zahteva sprememb v `services/opozorila.js` (le komentar »P-15«).

## Pogodba API

Oblika zapisa v obeh odgovorih:

```json
{
  "id": 7, "opis": "Zlomljen priključek", "razresen": false,
  "ustvarjeno": "2026-10-03T08:00:00.000Z", "razresenoOb": null,
  "rezervacijaId": 12,
  "kos": { "id": 3, "naziv": "Arduino Uno", "inventarnaStevilka": "A-003" },
  "uporabnik": { "id": 5, "ime": "Ana", "priimek": "Kos", "email": "ana@um.si" }
}
```

`ustvarjeno` in `razresenoOb` sta trenutka (ISO), ne datuma termina, zato ADR-0013 zanju ne velja.
Enako vrača že `GET /api/rezervacije/:id/opozorila`.

### `GET /api/poskodbe?razresen=true|false`

- Brez parametra vrne vse zapise. Razvrščeno po `ustvarjeno` padajoče, nato po `id` padajoče.
- `200`: seznam zapisov. `400`, če `razresen` ni `true` ali `false`. `401`, `403` (ni tehnik).

### `PATCH /api/poskodbe/:id/razresitev`

- Brez telesa. `200`: posodobljen zapis (`razresen: true`, `razresenoOb` = zdaj).
- `400` neveljaven id, `401`, `403` (ni tehnik), `404` ne obstaja, `409` že razrešen.

## Backend

### `services/poskodbe.js` (nov)

```js
// US-15: seznam zapisov o poškodbah in razrešitev.
export async function seznamPoskodb({ razresen }) { … findMany({ where: razresen === undefined ? {} : { razresen }, … }) }

export async function razresiPoskodbo(id, zdaj = new Date()) {
  // Pogojna posodobitev je atomična: hkratni razrešitvi ne moreta obe uspeti, drugi dobi 409.
  const { count } = await prisma.zapisPoskodbe.updateMany({
    where: { id, razresen: false },
    data: { razresen: true, razresenoOb: zdaj },
  });
  if (count === 0) {
    const obstaja = await prisma.zapisPoskodbe.findUnique({ where: { id }, select: { id: true } });
    throw obstaja ? new ApiError(409, 'Poškodba je že razrešena.') : new ApiError(404, 'Zapis o poškodbi ne obstaja.');
  }
  return predstaviPoskodbo(await prisma.zapisPoskodbe.findUnique({ where: { id }, select: izbira }));
}
```

**Odločitev:** `updateMany` s pogojem `razresen: false` namesto branja in pisanja v transakciji z
zaklepom. Zapis ima samo en prehod (`false → true`), zato pogojna posodobitev zadostuje in je
enostavnejša od `SELECT … FOR UPDATE`. `spremeniStatus` se ne uporablja, ker ne gre za status
rezervacije.

### `routes/poskodbe.js` (nov), priklop v `routes/index.js`

```js
poskodbeRouter.use(zahtevajPrijavo);
// GET /api/poskodbe?razresen= – zapisi o poškodbah (US-15), tehnik.
poskodbeRouter.get('/', zahtevajVlogo('TEHNIK'), validiraj(filterShema, 'query'), …);
// PATCH /api/poskodbe/:id/razresitev – razrešitev poškodbe (US-15), tehnik.
poskodbeRouter.patch('/:id/razresitev', zahtevajVlogo('TEHNIK'), validiraj(idShema, 'params'), …);
```

`filterShema`: `razresen: z.enum(['true', 'false']).optional().transform(…)`, kot `zamujene` v
`routes/rezervacije.js`. `ADMIN` dobi `403`, ker kriterij 5 dovoli razreševanje le tehniku. Seznam
je tudi samo za tehnika, ker stran obstaja le v njegovem meniju.

### Testi – `backend/tests/poskodbe.test.js`

Fiksen čas 12. 11. 2026. Pomočnik `poskodba(uporabnik, { razresen, opis, ustvarjeno })` kot v
`opozorila.test.js`.

- Seznam: filter `false`/`true`/brez, vsa polja (kriterij 1), vrstni red, `400` za `razresen=da`,
  `403` za vse ne-tehnike, `401`.
- Razrešitev: odgovor in baza z `razresenoOb` = fiksen čas (2), drugi poskus `409` brez spremembe
  `razresenoOb` (4), `404`, `400`, `403` za vse ne-tehnike z nespremenjeno bazo, `401` (5).
- Opozorila: `steviloNeporavnanihPoskodb` 2 → 1 → 0 na seznamu oddanih (3).
- `DELETE /api/poskodbe/:id` → `404`, zapis ostane (4).

## Frontend

### `src/api/poskodbe.js` (nov)

`seznamPoskodb({ signal })` (vse zapise, zavihka se razdelita lokalno) in `razresiPoskodbo(id)`.

### `src/pages/TehnikPoskodbe.jsx` (nova), pot `/tehnik/poskodbe`, meni »Poškodbe«

- `usePodatki(seznamPoskodb)`, `Zavihki` *Nerazrešene (n)* / *Razrešene (n)*, v vsakem `Tabela`
  s stolpci Uporabnik (ime in e-pošta), Oprema, Zapisano, Opis in pri nerazrešenih Dejanje
  (gumb z `aria-label="Označi kot razrešeno: <kos>"`) oziroma pri razrešenih Razrešeno (datum).
- `PotrditvenoOkno` (`naslov="Razrešitev poškodbe"`, besedilo »Ali je poškodba poravnana?«,
  `potrdi="Označi kot razrešeno"`, ni nevarno). Ob uspehu lokalna posodobitev prek `setPodatki`,
  `obvesti(…)`. Ob napaki sporočilo v oknu, ob `409` `osvezi()`.
- Prazno stanje za vsak zavihek: »Ni nerazrešenih poškodb« / »Ni razrešenih poškodb«.

### Testi – `frontend/tests/poskodbe.test.jsx`

Prikaz podatkov v zavihku Nerazrešene (1). Potrditev pred klicem, *Nazaj* brez klica, po potrditvi
`PATCH` in zapis v Razrešene z obvestilom (2). Napaka `409` v oknu. Izposojevalec nima dostopa.
Meni tehnika vsebuje »Poškodbe«.

## Dokumentacija

- `docs/04-arhitektura-in-tehnoloski-sklad.md`: vrstici za `GET /api/poskodbe` in
  `PATCH /api/poskodbe/:id/razresitev` namesto »Endpointa za US-15 in US-16 se določita …«
  (US-16 ostane).
- `docs/08-pregled-projekta.md`: US-15 implementirana (sklic na to specifikacijo).
- `docs/03-podatkovni-model.md`: v opisu `ZapisPoskodbe` odstrani »P-15«.
- ADR ni potreben: ni nove tehnologije ali vzorca (skill `nov-adr` ni uporabljen).

## Tveganja

| Tveganje | Ukrep |
|---|---|
| Hkratna razrešitev dveh tehnikov | pogojni `updateMany`, drugi dobi `409`; frontend ob `409` osveži seznam |
| Admin pričakuje dostop | kriterij 5 izrecno dovoli le tehnika; `403` je pokrit s testom |
| Veliko razrešenih zapisov sčasoma | seznam je majhen (oddelek); paginacija ni potrebna, `Tabela` ima svojo |
