---
name: nova-api-tocka
description: Postopek za dodajanje ali spreminjanje REST endpointa v backendu Rentaj.me (Express ruta z Zod validacijo in preverjanjem vloge, logika v servisu, testi s Supertest, vnos v dokument 04 in klic v frontend/src/api). Uporabi, kadar naloga zahteva nov /api/... endpoint, novo dejanje nad rezervacijo, opremo, uporabniki ali pravili, ali spremembo obstoječega odgovora API-ja.
---

# Nov endpoint v backendu

Sledi korakom po vrsti. Vsak korak ima merilo »končano«.

## 1. Določi pogodbo

Preden pišeš kodo, zapiši (v `plan.md` specifikacije ali v odgovor uporabniku):

- metodo in pot (`PATCH /api/rezervacije/:id/preklic`); dejanja nad virom so `PATCH /:id/<glagol-samostalnik>`,
- katere vloge smejo klicati (glej `docs/02-funkcionalnosti-in-obseg.md`) in kaj vrne prepovedana vloga (`403`),
- telo zahteve in odgovor (datumi `YYYY-MM-DD`, ADR-0013),
- vse napake s statusi: `400` neveljavni podatki, `401` brez prijave, `403` vloga ali tuj vir,
  `404` vir ne obstaja, `409` napačno stanje ali konflikt.

Končano: vsak kriterij sprejemljivosti iz zgodbe ima ustrezen status ali polje odgovora.

## 2. Servis (`backend/src/services/<vir>.js`)

- Poslovna logika gre v servis, ne v ruto. Servis prejme že preverjene podatke in `uporabnik`
  (`{ id, vloga }`), vrže `ApiError`.
- Sprememba statusa rezervacije **vedno** prek `spremeniStatus(id, novi, podatki, { include, dodatno })`
  iz `services/statusi.js`. Dovoljene prehode določa `PREHODI`; če prehod manjka, ga ne dodajaj
  brez potrditve (sprememba diagrama stanj v dokumentu 03).
- Dodatna preverjanja znotraj zaklenjene transakcije (npr. lastništvo) daj v `dodatno: (tx, rezervacija) => …`.
- Odgovor z rezervacijo pretvori s `predstaviRezervacijo` (od/do namesto zacetek/konec).
- Več zapisov hkrati → `prisma.$transaction`.

## 3. Ruta (`backend/src/routes/<vir>.js`)

Vzorec (glej `routes/rezervacije.js`):

```js
// PATCH /api/rezervacije/:id/preklic – lastnik prekliče oddano rezervacijo (US-13).
rezervacijeRouter.patch(
  '/:id/preklic',
  zahtevajVlogo(...IZPOSOJEVALCI),
  validiraj(idShema, 'params'),
  async (req, res) => {
    res.json(await prekliciRezervacijo(req.params.id, req.uporabnik));
  },
);
```

- Router ima že `use(zahtevajPrijavo)`. Vrstni red: `zahtevajVlogo` → `validiraj(params)` → `validiraj(body)` → handler.
- Sheme: ponovno uporabi `utils/sheme.js` (`idShema`, `besedilo`, `neobveznoBesedilo`, `datumShema`,
  `obdobjeShema`). Sporočila napak v slovenščini, za uporabnika.
- Nov router priklopi v `routes/index.js`. Statične poti (`/moje`) morajo biti pred `/:id`.
- Komentar nad ruto: metoda, pot, kdo, oznaka zgodbe.

## 4. Testi

Uporabi skill `testi-po-konvencijah`. Za endpoint so obvezni testi:

- uspešen primer (status + telo + stanje v bazi prek `prisma`),
- vsaka napaka iz koraka 1 (`401` brez piškotka, `403` za vsako prepovedano vlogo, `404`, `409`, `400`),
- za varnostna pravila (tuj vir) test, da se stanje v bazi **ni** spremenilo.

Datoteka `backend/tests/<funkcionalnost>.test.js`.

## 5. Dokumentacija in frontend

- Dodaj ali posodobi vrstico v tabeli API v `docs/04-arhitektura-in-tehnoloski-sklad.md`.
- Klic za frontend v `frontend/src/api/<vir>.js` prek `klic(pot, { metoda, telo })` s komentarjem
  oblike telesa.

## 6. Preveri

```bash
cd backend && npm run lint && npm run format:check && npm test
```

Končano: vse zeleno, nov endpoint v dokumentu 04, vsak kriterij zgodbe pokrit s testom.
