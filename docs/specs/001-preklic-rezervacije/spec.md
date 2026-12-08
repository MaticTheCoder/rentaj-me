# Specifikacija 001: Preklic oddane rezervacije

- **Zgodba:** [US-13](../../05-uporabniske-zgodbe.md#us-13-preklic-oddane-rezervacije) – F9 Preklic rezervacije s strani uporabnika
- **Vloge:** študent, asistent, profesor (izposojevalci)
- **Status:** sprejeto
- **Odvisnosti:** US-10 (stran *Moje izposoje*), diagram stanj v [dokumentu 03](../../03-podatkovni-model.md)
  (`ODDANA → PREKLICANA`), koledar zasedenosti (US-02)

## Problem

Uporabnik, ki opreme ne potrebuje več, nima načina, da bi sprostil termin. Oddana rezervacija
ostane v statusu `ODDANA`, dokler je tehnik ne obdela, in ves ta čas zaseda kose v koledarju
za druge uporabnike. Tehnik po nepotrebnem pregleduje rezervacije, ki niso več aktualne.

## Uporabniška zgodba

Kot študent želim preklicati svojo oddano rezervacijo, da sprostim termin za druge, če opreme ne
potrebujem več.

## Zahteve

### Funkcionalne

- **Z1** Na strani *Moje izposoje* je pri vsaki lastni rezervaciji s statusom `ODDANA` gumb
  *Prekliči*. Pri drugih statusih gumba ni.
- **Z2** Klik na *Prekliči* odpre potrditveno okno z vprašanjem »Ali res želite preklicati
  rezervacijo?«, podatki o rezervaciji (termin, oprema) in gumboma *Nazaj* ter *Prekliči rezervacijo*
  (nevarno dejanje, rdeč). Zapiranje okna (*Nazaj*, Esc, ×) ne spremeni ničesar.
- **Z3** Po potrditvi frontend pokliče `PATCH /api/rezervacije/:id/preklic`. Ob uspehu se okno zapre,
  prikaže se obvestilo »Rezervacija je preklicana«, rezervacija pa se premakne v zavihek *Pretekle*
  s sivo prečrtano značko »Preklicana«.
- **Z4** Backend spremeni status v `PREKLICANA` prek skupne funkcije za prehode stanj
  (`spremeniStatus`, zaklep vrstice). Drugih polj (`obdelalId`, razlog, komentar) ne spreminja.
- **Z5** Preklicana rezervacija ne zaseda več terminov – kosi so v koledarju zasedenosti
  (`GET /api/oprema/:id/zasedenost`) za ta termin spet prosti in jih je mogoče rezervirati.
- **Z6** Preklicane rezervacije ni mogoče ponovno aktivirati (končni status).

### Varnost in napake

| Primer | Odgovor |
|---|---|
| brez prijave | `401` |
| vloga `TEHNIK` ali `ADMIN` | `403` »Za to dejanje nimate pravic.« |
| tuja rezervacija | `403` »Preklicati je mogoče le lastno rezervacijo.«, stanje se ne spremeni |
| rezervacija ne obstaja / neveljaven `:id` | `404` / `400` |
| status ni `ODDANA` (npr. `ODOBRENA`, `PREKLICANA`) | `409` »Rezervacije s statusom »Odobrena« ni mogoče spremeniti v »Preklicana«.« |

Napaka API-ja se prikaže v potrditvenem oknu, okno ostane odprto.

## Sprejemni kriteriji

Prevzeti iz US-13 in dopolnjeni z merljivimi pogoji:

1. Gumb *Prekliči* je prikazan le pri lastnih rezervacijah s statusom `ODDANA`.
   *Preverjanje: frontend test – gumb pri `ODDANA` je, pri `ODOBRENA`, `IZDANA` in v zavihku Pretekle ga ni.*
2. Pred preklicem se prikaže pogovorno okno »Ali res želite preklicati rezervacijo?«; rezervacija se
   prekliče šele po potrditvi. *Preverjanje: frontend test – po kliku *Prekliči* ni klica API-ja; po
   *Nazaj* ni klica; po *Prekliči rezervacijo* natanko en klic `PATCH …/preklic`.*
3. Po preklicu ima rezervacija status `PREKLICANA`, njeni kosi pa so v koledarju zasedenosti za ta
   termin spet prosti. *Preverjanje: backend test – status v bazi; zasedenost kosa je prazna; nova
   rezervacija istega kosa v istem terminu uspe (`201`).*
4. Preklic tuje rezervacije vrne `403`; preklic rezervacije s statusom, ki ni `ODDANA`, vrne `409`.
   *Preverjanje: backend testi za tujo rezervacijo (status v bazi ostane `ODDANA`), za vse statuse
   razen `ODDANA`, za vlogi `TEHNIK` in `ADMIN` ter za `401` in `404`.*
5. Preklicana rezervacija se prikaže v zavihku *Pretekle* in je ni mogoče ponovno aktivirati.
   *Preverjanje: frontend test – po preklicu je kartica v *Pretekle* z značko »Preklicana«; backend
   test – drugi preklic vrne `409`.*

## Zunaj obsega

- Preklic odobrene rezervacije (zahteva dogovor s tehnikom; po dokumentu 02 ni dovoljen).
- Obvestilo tehniku o preklicu (e-pošta ipd.).
- Razlog preklica – model ga nima in zgodba ga ne zahteva.
- Preklic s strani tehnika ali administratorja (tehnik ima zavrnitev, US-06).

## Odprta vprašanja

Ni odprtih vprašanj. Endpoint je že predviden v dokumentu 04, prehod `ODDANA → PREKLICANA` pa v
diagramu stanj v dokumentu 03 in v `services/statusi.js`, zato migracija ni potrebna.
