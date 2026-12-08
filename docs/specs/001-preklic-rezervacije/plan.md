# Načrt 001: Preklic oddane rezervacije

Tehnični načrt za [spec.md](spec.md). Endpoint je narejen po skillu `nova-api-tocka`, testi po
skillu `testi-po-konvencijah`.

## Povzetek

Nov endpoint `PATCH /api/rezervacije/:id/preklic` za izposojevalce, ki prek obstoječe funkcije
`spremeniStatus` spremeni `ODDANA → PREKLICANA`. Na frontendu gumb *Prekliči* in potrditveno okno
(`PotrditvenoOkno`) na kartici rezervacije na strani *Moje izposoje*. Shema baze se ne spremeni:
status `PREKLICANA` in prehod v `PREHODI` že obstajata, koledar zasedenosti (`services/termini.js`)
pa `PREKLICANA` že izključuje, zato Z5 ne zahteva sprememb v poizvedbah.

## Pogodba API

`PATCH /api/rezervacije/:id/preklic` – brez telesa.

- `200`: rezervacija v obliki `predstaviRezervacijo` (`id`, `status: 'PREKLICANA'`, `od`, `do`,
  `namen`, `kosi`, …) – enako kot odgovor odobritve.
- Napake: `400` neveljaven id, `401`, `403` vloga ali tuja rezervacija, `404`, `409` napačen status
  (sporočilo iz `spremeniStatus`).

## Backend

### `services/rezervacije.js` – `prekliciRezervacijo(id, uporabnik)`

```js
export async function prekliciRezervacijo(id, uporabnik) {
  // Lastništvo pred prehodom: tuja rezervacija vrne 403 ne glede na status, zato odgovor ne
  // razkrije stanja tuje rezervacije. uporabnikId se nikoli ne spremeni – branje zunaj
  // transakcije je varno.
  const lastnik = await prisma.rezervacija.findUnique({ where: { id }, select: { uporabnikId: true } });
  if (!lastnik) throw new ApiError(404, 'Rezervacija ne obstaja.');
  if (lastnik.uporabnikId !== uporabnik.id) throw new ApiError(403, 'Preklicati je mogoče le lastno rezervacijo.');
  return predstaviRezervacijo(await spremeniStatus(id, 'PREKLICANA', {}, { include: vkljuciKose }));
}
```

**Odločitev:** lastništvo se ne preverja v `dodatno` znotraj `spremeniStatus`, ker ta najprej preveri
prehod (`409`) in šele nato pokliče `dodatno` – tuja odobrena rezervacija bi vrnila `409` namesto
`403`. Spreminjanje skupne funkcije `spremeniStatus` ni potrebno. Hkratni preklic in odobritev
razreši zaklep `FOR UPDATE` v `spremeniStatus`: drugi prehod dobi `409`.

### `routes/rezervacije.js`

```js
// PATCH /api/rezervacije/:id/preklic – lastnik prekliče oddano rezervacijo (US-13).
rezervacijeRouter.patch('/:id/preklic', zahtevajVlogo(...IZPOSOJEVALCI), validiraj(idShema, 'params'), …)
```

`TEHNIK` in `ADMIN` dobita `403` od `zahtevajVlogo` (nista izposojevalca).

### Testi – `backend/tests/preklic.test.js`

Fiksen čas 10. 11. 2026, termin 20.–22. 11. Primeri iz sprejemnih kriterijev 3 in 4:
uspešen preklic (odgovor + baza), zasedenost po preklicu prazna in nova oddaja istega kosa `201`,
tuja `403` (baza nespremenjena, tudi pri tuji `ODOBRENA`), `409` za `ODOBRENA`, `IZDANA`,
`VRNJENA`, `ZAVRNJENA`, `PREKLICANA` (drugi preklic), `403` za `TEHNIK`/`ADMIN`, `401`, `404`, `400`.

## Frontend

### `src/api/rezervacije.js`

`export const prekliciRezervacijo = (id) => klic(\`/api/rezervacije/${id}/preklic\`, { metoda: 'PATCH' });`

### `src/pages/MojeIzposoje.jsx`

- `KarticaRezervacije` dobi prop `onPreklic`; pri `r.status === 'ODDANA'` izriše
  `<Gumb razlicica="sekundarni" velikost="majhna">Prekliči</Gumb>` z `aria-label`, ki vsebuje termin
  (več kartic → enolično dostopno ime za bralnike zaslona in teste).
- Stran hrani `zaPreklic` (izbrana rezervacija), `posiljanje`, `napakaPreklica`.
  `PotrditvenoOkno` z `naslov="Preklic rezervacije"`, besedilom »Ali res želite preklicati
  rezervacijo?« (dokument 07, besedila), terminom in seznamom opreme, `potrdi="Prekliči rezervacijo"`,
  `nevarno`.
- Ob uspehu: lokalna posodobitev seznama prek `setPodatki` (zamenja rezervacijo z odgovorom, ohrani
  `zamujena`/`dniZamude`), `obvesti('Rezervacija je preklicana')`, zapre okno. Ni ponovnega nalaganja
  – zavihka se preračunata iz `podatki`.
- Ob napaki: `napakaPreklica = napaka.message`, okno ostane odprto. Ob `409` (npr. tehnik je vmes
  odobril) se seznam osveži (`osvezi()`), da uporabnik vidi novi status.
- Komentar na vrhu datoteke posodobiti (preklic ni več »P-13«).

### Testi – `frontend/tests/mojeIzposoje.test.jsx`

Test »gumba Prekliči ni (US-13 ni v MVP)« se nadomesti z novim `describe('preklic (US-13)')`:
gumb le pri `ODDANA` (kriterij 1); potrditev pred klicem, *Nazaj* brez klica (2); po potrditvi
`PATCH` in kartica v *Pretekle* z »Preklicana«, obvestilo (3, 5); napaka `409` prikazana v oknu.

## Dokumentacija

- `docs/04-arhitektura-in-tehnoloski-sklad.md`: vrstica `preklic` – odstrani »še ni izvedeno«,
  vloge »študent, asistent, profesor (lastnik)«.
- `docs/08-pregled-projekta.md`: US-13 je implementirana (sklic na to specifikacijo).
- ADR ni potreben: ni nove tehnologije ali vzorca (skill `nov-adr` ni uporabljen).

## Tveganja

| Tveganje | Ukrep |
|---|---|
| Hkratni preklic in odobritev | zaklep `FOR UPDATE` v `spremeniStatus`, drugi dobi `409`; frontend ob `409` osveži seznam |
| Razkritje tuje rezervacije | lastništvo pred preverjanjem statusa, `403` ne glede na status |
| Zastarel frontend test (»gumba Prekliči ni«) | nadomeščen s testi novega obnašanja |
