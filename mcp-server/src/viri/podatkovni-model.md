# Rentaj.me – podatkovni model in pravila (za agenta)

Sistem za izposojo opreme na oddelku. Agent je prijavljen kot **tehnik**: pregleduje rezervacije,
jih odobri ali zavrne in preverja zasedenost opreme. Vir resnice: `backend/prisma/schema.prisma`
in `docs/03-podatkovni-model.md`.

## Entitete

| Entiteta | Ključna polja |
|---|---|
| Uporabnik | `id`, `ime`, `priimek`, `email`, `vloga` (STUDENT, ASISTENT, PROFESOR, TEHNIK, ADMIN), `aktiven` |
| Kategorija | `id`, `naziv` (enoličen), `opis` |
| KosOpreme | `id`, `inventarnaStevilka` (enolična, npr. A-014), `naziv`, `kategorija`, `status` (NA_VOLJO, V_OKVARI, UMAKNJEN), `trenutnoStanje` (BREZHIBNO, OBRABLJENO, POSKODOVANO) |
| Rezervacija | `id`, `uporabnik`, `od`, `do` (YYYY-MM-DD, oba vključena), `namen`, `dolgorocna`, `status`, `razlogZavrnitve`, `komentarTehnika`, `obdelal` (tehnik), `izdanoOb`, `vrnjenoOb` |
| PostavkaRezervacije | en kos v rezervaciji; `stanjeObIzdaji`, `stanjeObVracilu` |
| ZapisPoskodbe | poškodba na postavki ob vračilu; `opis`, `razresen` |
| PraviloIzposoje | po vlogi: `maxKosov`, `maxDni`, `maxDniDolgorocno` (le profesor) |

## Statusi rezervacije in dovoljeni prehodi

```
ODDANA ──odobritev (tehnik)──▶ ODOBRENA ──izdaja (tehnik)──▶ IZDANA ──vračilo (tehnik)──▶ VRNJENA
  │ ├──zavrnitev (tehnik, obvezen razlog)──▶ ZAVRNJENA
  │ └──preklic (lastnik)──▶ PREKLICANA
```

- `ZAVRNJENA`, `PREKLICANA`, `VRNJENA` so končni – ne spreminjajo se več.
- Odobriti ali zavrniti je mogoče **le** rezervacijo s statusom `ODDANA`; sicer backend vrne `409`.
- **Zamujena** ni shranjen status: rezervacija je zamujena, ko je `IZDANA` in je rok (`do`) potekel
  (ADR-0007). API vrne `zamujena: true` in `dniZamude`.
- Termin zasedajo le `ODDANA`, `ODOBRENA`, `IZDANA`. Zavrnitev ali preklic termin sprosti.

## Razlogi zavrnitve (`razlog`)

| Vrednost | Pomen – kdaj ga uporabiti |
|---|---|
| `ZAMUJENA_IZPOSOJA` | uporabnik ima vsaj eno zamujeno (nevrnjeno) izposojo |
| `NEPORAVNANA_POSKODBA` | uporabnik ima nerazrešen zapis o poškodbi |
| `OPREMA_V_OKVARI` | kos je v okvari ali na servisu |
| `POTREBNA_ZA_VAJE` | oprema je v tem terminu potrebna za izvedbo vaj |
| `NEUSTREZEN_NAMEN` | namen izposoje ni skladen s pravili oddelka |

## Opozorila (US-11)

Pri vsaki rezervaciji na seznamu sta `steviloZamud` (zamujene izposoje uporabnika) in
`steviloNeporavnanihPoskodb`. Opozorilo **ne** onemogoča odobritve – odloči tehnik. Običajna praksa:
uporabnika z zamudo ali neporavnano poškodbo zavrni z ustreznim razlogom in v komentarju navedi,
katero izposojo ali poškodbo mora najprej urediti.

## Pravila izposoje (privzeto)

| Vloga | Največ kosov hkrati | Najdaljše trajanje |
|---|---|---|
| Študent | 3 | 7 dni |
| Asistent | 20 | 7 dni |
| Profesor | 20 | 7 dni, dolgoročno do 180 dni |

Pravila preveri backend ob oddaji; tehnik jih ob odobritvi ne preverja znova.

## Datumi

API sprejema in vrača datume `YYYY-MM-DD` v pasu Europe/Ljubljana. `od` in `do` sta oba
vključena: rezervacija od 2026-11-20 do 2026-11-22 traja 3 dni (ADR-0013).
