# MCP strežnik Rentaj.me

MCP strežnik, prek katerega kodirni agent (npr. Claude Code) **uporablja** aplikacijo Rentaj.me z
vlogo **tehnika**: pregleduje oddane rezervacije z opozorili, išče opremo, preverja zasedenost ter
rezervacije odobri ali zavrne. Strežnik ne dostopa do baze – vsako orodje kliče obstoječi REST API
backenda (`/api/...`), zato veljajo enaka pravila, pravice in validacija kot v spletni aplikaciji.

- **SDK:** uradni TypeScript SDK [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) (koda v JavaScriptu, ESM, Node ≥ 22), validacija z Zod.
- **Prenos:** stdio – strežnik teče lokalno, agent ga zažene sam (`.mcp.json` v korenu repozitorija).
- **Avtentikacija:** ločen račun agenta z vlogo `TEHNIK`. Strežnik se prijavi prek obstoječe prijave
  (`POST /api/auth/prijava`), piškotek z JWT hrani v pomnilniku in se ob poteku seje (401) sam znova
  prijavi. Račun z drugo vlogo (npr. `ADMIN`) strežnik zavrne.

```
agent ──stdio/MCP──▶ mcp-server (src/index.js) ──HTTP + piškotek JWT──▶ backend /api ──▶ PostgreSQL
```

## Zagon

### 1. Backend in račun agenta

```bash
docker compose up -d                       # v korenu repozitorija; backend na http://localhost:3000
docker compose exec backend npm run db:seed   # testni računi (samo razvoj)
cd mcp-server && npm ci
```

Poverilnice niso v repozitoriju – nastavi jih v okolju (npr. v `~/.zshrc` ali pred zagonom agenta):

```bash
export RENTAJ_API_URL=http://localhost:3000          # neobvezno, to je privzeto
export RENTAJ_AGENT_EMAIL=agent@rentaj.test
export RENTAJ_AGENT_GESLO="$(openssl rand -hex 12)"  # zapomni si ga; vsaj 8 znakov
```

Račun agenta ustvari administrator – v aplikaciji (*Uporabniki → Nov uporabnik*, vloga Tehnik) ali s
skripto, ki uporabi obstoječi API administratorja (`POST /api/uporabniki`):

```bash
RENTAJ_ADMIN_EMAIL=admin@rentaj.test RENTAJ_ADMIN_GESLO=admin123 npm run ustvari-agenta
# Ustvarjen račun agenta agent@rentaj.test (id 6, vloga TEHNIK).
# Prijava agenta deluje.
```

### 2. Preizkus brez agenta

```bash
npm run preizkus     # zažene strežnik prek stdio, izpiše orodja in vire, pokliče le orodja za branje
npm run inspector    # MCP Inspector v brskalniku (interaktivno klicanje orodij)
```

### 3. Z agentom (Claude Code)

Strežnik `rentaj` je v [`../.mcp.json`](../.mcp.json); okoljske spremenljivke se prenesejo iz
lupine, v kateri zaženeš agenta:

```bash
cd rentaj-me                       # koren repozitorija
claude mcp list                    # rentaj: node mcp-server/src/index.js - ✔ Connected
claude
```

V `.claude/settings.json` so orodja za branje dovoljena brez potrjevanja, za **odobritev in zavrnitev
agent vedno vpraša uporabnika** (`ask`).

## Orodja

| Orodje | Vrsta | Argumenti | Backend |
|---|---|---|---|
| `seznam_rezervacij` | branje | `status?` (ODDANA, ODOBRENA, …), `zamujene?` (bool, ne skupaj s `status`) | `GET /api/rezervacije` |
| `podrobnosti_rezervacije` | branje | `id` (pozitivno celo število) | `GET /api/rezervacije/:id` + `/opozorila` |
| `poisci_opremo` | branje | `iskanje?`, `kategorija?` (delno ujemanje), `vkljuciUmaknjene?` | `GET /api/oprema` |
| `zasedenost_kosa` | branje | `kosId`, `od`, `do` (YYYY-MM-DD, `do` ≥ `od`) | `GET /api/oprema/:id/zasedenost` |
| `odobri_rezervacijo` | pisanje | `id` | `PATCH /api/rezervacije/:id/odobritev` |
| `zavrni_rezervacijo` | pisanje (končno) | `id`, `razlog` (5 vrednosti), `komentar?` (≤ 500 znakov) | `PATCH /api/rezervacije/:id/zavrnitev` |

- Vsako orodje ima opis (kdaj ga uporabiti), Zod shemo argumentov in anotacije (`readOnlyHint`,
  `destructiveHint`). Neveljaven vhod zavrne že strežnik – backend se ne pokliče.
- Odgovori so skrajšani za agenta (npr. `"Ana Novak <ana@rentaj.test>, STUDENT"`, `"Arduino Uno (A-001)"`).
- Napake backenda (`400` z napakami po poljih, `403`, `404`, `409`) se vrnejo kot rezultat z
  `isError` in sporočilom backenda, npr. `Napaka backenda (HTTP 409): Rezervacije s statusom
  »Odobrena« ni mogoče spremeniti v »Zavrnjena«.`

## Viri

| URI | Vsebina |
|---|---|
| `rentaj://podatkovni-model` | Markdown: entitete, statusi rezervacij in dovoljeni prehodi, razlogi zavrnitve in kdaj jih uporabiti, opozorila, pravila izposoje po vlogah, oblika datumov ([`src/viri/podatkovni-model.md`](src/viri/podatkovni-model.md)) |
| `rentaj://kategorije` | JSON: trenutne kategorije opreme iz aplikacije (`GET /api/kategorije`) |

## Primer uporabe z agentom

Naloga za agenta (zahteva več klicev orodij – branje, odločitev, pisanje):

> Preko MCP strežnika rentaj preglej vse oddane rezervacije. Za vsako preveri opozorila uporabnika
> in ali je namen skladen s pravili oddelka (preberi vir rentaj://podatkovni-model). Rezervacije brez
> težav odobri, ostale zavrni z ustreznim razlogom in kratkim komentarjem za uporabnika. Na koncu
> mi v tabeli povzemi, kaj si naredil.

Pričakovan potek:

1. `resources/read rentaj://podatkovni-model` – statusi, razlogi zavrnitve.
2. `seznam_rezervacij { status: "ODDANA" }` – npr. 3 rezervacije.
3. `podrobnosti_rezervacije { id }` za vsako – opozorila (zamude, poškodbe).
4. `odobri_rezervacijo { id: 1 }`, `odobri_rezervacijo { id: 2 }` – agent vpraša za potrditev.
5. `zavrni_rezervacijo { id: 3, razlog: "NEUSTREZEN_NAMEN", komentar: "Oprema je namenjena študijskim in raziskovalnim namenom …" }`.
6. Povzetek v tabeli. Rezultat je viden tudi v aplikaciji: tehnik na *Nadzorni plošči*, uporabniki
   na *Moje izposoje* (zavrnjena z razlogom in komentarjem).

Druge naloge, za katere je strežnik uporaben: »Kateri uporabniki imajo zamujene izposoje in koliko
dni?« (`seznam_rezervacij { zamujene: true }`), »Je kakšen Arduino prost od 15. do 17. 12.?«
(`poisci_opremo` + `zasedenost_kosa`).

## Razvoj

```bash
npm test             # Vitest: orodja prek pravega MCP odjemalca (InMemoryTransport) in lažnega backenda
npm run lint         # ESLint
npm run format       # Prettier
```

| Datoteka | Namen |
|---|---|
| `src/index.js` | vstopna točka (stdio); sporočila samo na stderr, stdout je za protokol |
| `src/streznik.js` | `ustvariStreznik(backend)` – orodja, viri, sheme |
| `src/backend.js` | odjemalec za REST API: prijava, piškotek, ponovna prijava ob 401, `NapakaBackenda` |
| `src/nastavitve.js` | branje in validacija okoljskih spremenljivk |
| `scripts/ustvariAgenta.js` | ustvari račun agenta prek API-ja administratorja |
| `scripts/preizkus.js` | preizkus proti pravemu backendu (le branje) |

Novo orodje: dodaj ga v `src/streznik.js` z opisom, Zod shemo in anotacijami, kliči obstoječi
endpoint prek `backend.klic`, napiši test v `tests/streznik.test.js` in ga dodaj v tabelo zgoraj.
Če endpointa še ni, ga najprej dodaj po skillu `nova-api-tocka`.
