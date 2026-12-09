# Specifikacija 002: Razrešitev poškodbe

- **Zgodba:** [US-15](../../05-uporabniske-zgodbe.md#us-15-razrešitev-poškodbe) – F11 Zapis in razreševanje poškodb
- **Vloge:** tehnik
- **Status:** sprejeto
- **Odvisnosti:** zapis o poškodbi ob vračilu (US-08), opozorila tehniku (US-11), entiteta
  `ZapisPoskodbe` v [dokumentu 03](../../03-podatkovni-model.md), stran *Poškodbe* v
  [dokumentu 07](../../07-oblikovanje.md) (5.8)

## Problem

Zapis o poškodbi nastane ob vračilu z `razresen = false`, a ga ni mogoče zapreti. Opozorilo o
neporavnani poškodbi zato ostane pri vseh prihodnjih rezervacijah uporabnika, tudi ko je bila
oprema že popravljena ali nadomeščena. Tehnik nima pregleda nad odprtimi poškodbami, ker so vidne
le posredno, prek opozoril pri posamezni rezervaciji.

## Uporabniška zgodba

Kot tehnik želim neporavnano poškodbo označiti kot razrešeno, ko je oprema popravljena ali
nadomeščena, da uporabniku odstranim opozorilo.

## Zahteve

### Funkcionalne

- **Z1** Nova stran *Poškodbe* (`/tehnik/poskodbe`) v meniju tehnika. Ima zavihka *Nerazrešene* in
  *Razrešene* s številom zapisov. Nerazrešene so privzeti zavihek.
- **Z2** Pri vsakem zapisu so prikazani uporabnik (ime, priimek, e-pošta), kos z inventarno
  številko, datum zapisa in opis poškodbe. Razrešen zapis ima še datum razrešitve. Seznam je
  razvrščen od najnovejšega zapisa.
- **Z3** Pri nerazrešenem zapisu je gumb *Označi kot razrešeno*. Odpre potrditveno okno z
  vprašanjem »Ali je poškodba poravnana?«, opisom in kosom ter gumboma *Nazaj* in
  *Označi kot razrešeno*. Zapiranje okna ne spremeni ničesar.
- **Z4** Po potrditvi frontend pokliče `PATCH /api/poskodbe/:id/razresitev`. Backend nastavi
  `razresen = true` in `razresenoOb` na trenutni čas. Drugih polj ne spreminja.
- **Z5** Ob uspehu se okno zapre, prikaže se obvestilo »Poškodba je označena kot razrešena«, zapis
  pa se premakne v zavihek *Razrešene*.
- **Z6** Razrešene poškodbe se ne štejejo več v opozorila (`steviloNeporavnanihPoskodb`,
  `GET /api/rezervacije/:id/opozorila`). Če ima uporabnik še drugo nerazrešeno poškodbo, opozorilo
  ostane.
- **Z7** Zapisa o poškodbi ni mogoče izbrisati ali ponovno odpreti (API nima takega endpointa).

### Varnost in napake

| Primer | Odgovor |
|---|---|
| brez prijave | `401` |
| vloga, ki ni `TEHNIK` (tudi `ADMIN`) | `403` »Za to dejanje nimate pravic.« |
| zapis ne obstaja / neveljaven `:id` | `404` »Zapis o poškodbi ne obstaja.« / `400` |
| zapis je že razrešen | `409` »Poškodba je že razrešena.«, `razresenoOb` se ne spremeni |
| neveljaven filter `?razresen=` | `400` |

Napaka API-ja se prikaže v potrditvenem oknu, okno ostane odprto. Ob `409` se seznam osveži.

## Sprejemni kriteriji

Prevzeti iz US-15 in dopolnjeni z merljivimi pogoji:

1. Stran *Poškodbe* prikaže vse zapise z `razresen = false` z uporabnikom, kosom z inventarno
   številko, datumom in opisom. *Preverjanje: backend test – `GET /api/poskodbe?razresen=false`
   vrne le nerazrešene z vsemi polji; frontend test – vrstica v zavihku Nerazrešene vsebuje vse
   podatke.*
2. Po kliku *Označi kot razrešeno* in potrditvi se nastavi `razresen = true` in `razresenoOb` na
   trenutni čas. *Preverjanje: backend test – odgovor in baza (fiksen čas); frontend test – brez
   potrditve ni klica, po potrditvi natanko en `PATCH …/razresitev` in zapis v zavihku Razrešene.*
3. Po razrešitvi opozorilo pri oddanih rezervacijah uporabnika izgine, če nima drugih
   nerazrešenih poškodb. *Preverjanje: backend test – `steviloNeporavnanihPoskodb` pade z 2 na 1
   in z 1 na 0 na `GET /api/rezervacije?status=ODDANA`.*
4. Zapisa ni mogoče izbrisati, razrešen zapis ostane viden. *Preverjanje: backend test –
   `DELETE /api/poskodbe/:id` vrne `404`, razrešen zapis je v `GET /api/poskodbe?razresen=true`;
   drugi poskus razrešitve vrne `409`.*
5. Razreševanje je dostopno le tehniku, druge vloge dobijo `403`. *Preverjanje: backend testi za
   `STUDENT`, `ASISTENT`, `PROFESOR`, `ADMIN` (zapis v bazi ostane nespremenjen) in za `401`.*

## Zunaj obsega

- Zavihek *Zgodovina* na strani kosa (US-16). Razrešen zapis je tam viden, ko bo US-16
  implementirana. Do takrat je viden v zavihku *Razrešene*.
- Opomba ali komentar ob razrešitvi in kdo je razrešil. Model teh polj nima, zgodba jih ne zahteva
  (sprememba modela bi zahtevala migracijo).
- Sprememba trenutnega stanja kosa ob razrešitvi. Stanje kosa tehnik uredi v inventarju (US-19).
- Zavrnitev oddaje rezervacije zaradi neporavnane poškodbe (F4, ni v MVP).

## Odprta vprašanja

Ni odprtih vprašanj. Model `ZapisPoskodbe` že ima polji `razresen` in `razresenoOb`, opozorila
(`services/opozorila.js`) pa že štejejo le `razresen = false`, zato migracija ni potrebna.
