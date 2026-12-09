# AGENTS.md – navodila za kodirnega agenta

Rentaj.me je spletni sistem za izposojo opreme na oddelku (React + Express + PostgreSQL/Prisma).
Ta datoteka je izhodišče za agenta. Podrobnosti so v `docs/` in v skillih (`.claude/skills/`).

## Ukazi

Node 24, Docker z Docker Compose. Vsi npm ukazi se poženejo v `backend/` ali `frontend/`.

| Namen | Backend (`cd backend`) | Frontend (`cd frontend`) |
|---|---|---|
| Namestitev | `npm ci` in `npm run db:generate` | `npm ci` |
| Zagon | `npm run dev` (baza v Compose) | `npm run dev` (proxy `/api` na backend) |
| Lint | `npm run lint` | `npm run lint` |
| Oblikovanje | `npm run format` / `npm run format:check` | enako |
| Testi | `npm test` | `npm test` |
| Pokritost | `npm run test:coverage` | `npm run test:coverage` |
| Build | – (Docker slika `Dockerfile.prod`) | `npm run build` |

Celoten sistem: `docker compose up -d` (baza, backend, frontend), nato
`docker compose exec backend npm run db:seed`. Zdravje: `curl localhost:3000/api/zdravje`.

**Backend testi potrebujejo bazo PostgreSQL**, ki teče v Compose (`docker compose up -d db`).
Testi uporabljajo ločeno bazo `<ime>_test` (nastane sama, `tests/testnaBaza.js`). Če `DATABASE_URL`
v `.env` ne kaže na bazo projekta (npr. baza teče na drugih vratih), podaj naslov eksplicitno:
`TEST_DATABASE_URL=postgresql://rentaj:rentaj@localhost:5433/rentaj_test npm test`.
Frontend testi bazo ne potrebujejo (lažni `fetch`).

Znane pasti lokalnega okolja:

- Če se na gostitelju Vitest ne zažene (»Timeout waiting for worker«) ali testi padejo z
  »Test timed out in 5000ms« pod obremenitvijo, poženi teste v containerju, kjer koda že teče:
  `docker compose exec frontend npx vitest run --maxWorkers=2 --testTimeout=30000`.
  Konfiguracije testov zaradi tega ne spreminjaj – CI teče z privzetimi nastavitvami.
- Lokalni mapi `coverage/` (iz `test:coverage`) in `frontend/dist/` (iz `npm run build`) nista v
  gitu, a povzročita opozorila ESLint in Prettier. Ta opozorila ignoriraj ali mapi pobriši; CI ju
  nima.
- Claude Code zaženi v korenu repozitorija (`rentaj-me/`), sicer se `.claude/settings.json`
  (dovoljenja, hook) in `.mcp.json` ne naložita.

## Pravilo pred oddajo spremembe

Preden rečeš, da je naloga končana, ali narediš commit, v **vsakem** spremenjenem delu
(`backend/`, `frontend/`) poženi in popravi do zelenega:

```bash
npm run lint && npm run format:check && npm test
```

Če testa ne moreš pognati (npr. ni baze), to izrecno povej – ne trdi, da testi uspejo.
Enake korake izvaja CI (`.github/workflows/ci-cd.yml`: lint → build → test).

## Struktura

```
backend/
  src/routes/        Express routerji (validacija + dostop), priklop v routes/index.js
  src/services/      poslovna logika, transakcije, prehodi statusov (statusi.js)
  src/middleware/    zahtevajPrijavo, zahtevajVlogo, validiraj (Zod), obdelajNapako
  src/utils/         ApiError, skupne Zod sheme (sheme.js), datumi (ADR-0013)
  prisma/            schema.prisma, migracije, seed.js
  tests/             Vitest + Supertest; pomocniki.js (ustvariUporabnika, ustvariKos …)
frontend/
  src/pages/         strani (ena na pot), poti v src/poti.jsx
  src/components/    skupne komponente (Gumb, PogovornoOkno, Tabela …)
  src/api/           klici API-ja, vsi gredo skozi api/klic.js
  src/hooks/         usePodatki, useObrazec
  tests/             Vitest + Testing Library; pomocniki.jsx (izrisi, lazniBackend)
docs/                dokumentacija (glej spodaj), docs/specs/ specifikacije funkcionalnosti
.claude/             nastavitve agenta (dovoljenja, hooki) in skilli
mcp-server/          MCP strežnik za uporabo aplikacije (src/streznik.js orodja in viri, tests/)
```

## Dokumentacija – kdaj jo prebrati

| Kdaj | Preberi |
|---|---|
| Nova funkcionalnost ali sprememba obnašanja | `docs/05-uporabniske-zgodbe.md` (kriteriji US-xx), `docs/02-funkcionalnosti-in-obseg.md` (vloge) |
| Sprememba modela, statusov, prehodov | `docs/03-podatkovni-model.md` |
| Nov endpoint | `docs/04-arhitektura-in-tehnoloski-sklad.md` (tabela API) – posodobi jo |
| Frontend: postavitev, komponente | `docs/06-wireframes.md`, `docs/07-oblikovanje.md`, `docs/oblikovanje.md` |
| Arhitekturna odločitev ali dvom »zakaj je tako« | `docs/adr/` (npr. ADR-0007 zamude, ADR-0013 termini) |
| Delo po specifikaciji | `docs/specs/NNN-ime/` (`spec.md` → `plan.md` → `tasks.md`) |

Pri vsakem delu, ki implementira zgodbo, v komentarju kode navedi oznako (npr. `// US-13`).

## Konvencije

- **Jezik:** imena spremenljivk, funkcij, datotek, komentarji in sporočila za uporabnika so v
  **slovenščini** (`ustvariKos`, `zahtevajVlogo`, `sporocilo`). Enumi v bazi z velikimi
  črkami (`ODDANA`, `NA_VOLJO`). Angleščina le za ustaljene tehnične izraze.
- **Oblikovanje:** Prettier (`singleQuote`, `printWidth: 100`, `trailingComma: all`), ESLint.
- **Backend:** ruta = `validiraj(shema)` + `zahtevajVlogo(...)` + klic servisa; logika v
  `services/`. Napake vrzi kot `new ApiError(status, 'Sporočilo.')`; odgovor napake je vedno
  `{ sporocilo }`, pri 400 še `napake: [{ polje, sporocilo }]`. Spremembe statusa rezervacije
  samo prek `spremeniStatus` (`services/statusi.js`). Datumi v API-ju so `YYYY-MM-DD` (ADR-0013).
- **Frontend:** komponente `PascalCase.jsx`, ostalo `camelCase.js`. Klici API-ja samo v
  `src/api/` prek `klic()`. Barve in razmiki iz Tailwind tokenov v `index.css`, ne ad hoc.
- **Testi:** ime testa opisuje obnašanje v slovenščini; `describe` navede zgodbo (`'… (US-13)'`).
  Backend testi s fiksnim časom (`vi.setSystemTime`). Glej skill `testi-po-konvencijah`.
- **Git:** ena funkcionalnost = ena veja (`backend/…`, `frontend/…`, `feat/…`, `docs/…`),
  v `main` samo prek pull requesta z zelenim CI. Sporočila commitov v slovenščini, velevnik
  (»Dodaj preklic rezervacije.«).
- **Brez pripisa agentu:** NIKOLI ne dodajaj »Generated with Claude Code«, `Co-Authored-By` ali
  kakršnegakoli drugega pripisa agentu v commite, PR-je, kodo ali dokumentacijo in ne
  prevzemaj avtorstva ali odgovornosti za spremembe.

## Skilli (`.claude/skills/`)

| Skill | Kdaj |
|---|---|
| `nova-api-tocka` | dodajanje ali spreminjanje REST endpointa (ruta, servis, test, dokument 04) |
| `testi-po-konvencijah` | pisanje backend ali frontend testov |
| `nov-adr` | zapis arhitekturne odločitve v `docs/adr/` |

## Česa ne spreminjaj brez izrecne potrditve uporabnika

Pred spremembo teh datotek se ustavi, pojasni, kaj bi spremenil in zakaj, ter počakaj na »da«:

- `backend/prisma/schema.prisma` in `backend/prisma/migrations/` (migracij nikoli ne urejaj ročno;
  nikoli ne poganjaj `prisma migrate reset` ali `db push`),
- `.github/workflows/` (CI/CD in namestitev v produkcijo),
- `.env`, `.env.*`, `docker-compose.yml`, `Dockerfile*`, `vite.config.js`, `vitest.config.js`,
- `package.json` odvisnosti in `package-lock.json` (nov paket samo po dogovoru),
- sprejeti ADR-ji (vsebinsko se ne spreminjajo – napiši nov ADR, ki nadomesti starega),
- `.claude/settings.json` in `.mcp.json`.

## Varnostne omejitve (`.claude/settings.json`)

- **Prepovedano branje:** `.env`, `.env.*` (razen `.env.example`), `*.pem`, `*.key`, `id_rsa*`,
  `secrets/`. Potrebne nastavitve so opisane v `.env.example`.
- **Prepovedani ukazi:** `rm -rf`, `git push --force` / `-f`, `git reset --hard`, `git clean -f`,
  `prisma migrate reset`, `prisma db push`, `docker compose down -v`, `sudo`.
- **Potrdi uporabnik:** `git push`, `git commit`, `gh pr create/merge`, `npm install <paket>`.
- **Hook:** po vsakem `Edit`/`Write` na `.js`/`.jsx` v `backend/` ali `frontend/` se samodejno
  poženeta Prettier in ESLint (`--fix`) na tej datoteki (`.claude/hooks/oblikuj.sh`). Preostale
  napake ESLint hook vrne agentu, ki jih mora popraviti.
- Agent nikoli ne združi (merge) pull requesta – to naredi človek po pregledu.

## MCP (`.mcp.json`)

- `github` – issues, pull requesti, stanje CI. Token iz `GITHUB_PERSONAL_ACCESS_TOKEN` (`gh auth token`).
- `rentaj` – lasten strežnik v `mcp-server/`: agent **uporablja** aplikacijo kot tehnik (rezervacije,
  oprema, odobritev, zavrnitev). Poverilnice `RENTAJ_AGENT_EMAIL`, `RENTAJ_AGENT_GESLO` (in
  `RENTAJ_API_URL`) iz okolja; navodila v `mcp-server/README.md`. Za vprašanja o podatkih v aplikaciji
  (»katere rezervacije čakajo«, »je kos prost«) uporabi orodja `rentaj`, ne SQL in ne curl.
  Odobritev in zavrnitev spreminjata pravo stanje – izvedi ju le, ko uporabnik to izrecno zahteva.
- Spremembe `mcp-server/`: `cd mcp-server && npm run lint && npm run format:check && npm test`;
  nova orodja kličejo obstoječi API (`backend.klic`), nikoli baze neposredno.
