# Naloge 001: Preklic oddane rezervacije

Iz [plan.md](plan.md). Vsaka naloga ima merilo »končano«. Po vsaki skupini: lint + testi v
spremenjenem delu (AGENTS.md, »Pravilo pred oddajo«).

## Backend (skill `nova-api-tocka`, `testi-po-konvencijah`)

- [x] **T1** Test najprej: `backend/tests/preklic.test.js` z vsemi primeri iz plana (kriterija 3, 4,
      drugi preklic iz 5). *Končano: testi obstajajo in padejo (endpoint ne obstaja → 404).*
- [x] **T2** `prekliciRezervacijo(id, uporabnik)` v `services/rezervacije.js` – lastništvo pred
      prehodom, prehod prek `spremeniStatus`. *Končano: funkcija izvožena, komentar z US-13.*
- [x] **T3** Ruta `PATCH /:id/preklic` v `routes/rezervacije.js` (`IZPOSOJEVALCI`, `idShema`).
      *Končano: T1 zelen.*
- [x] **T4** `cd backend && npm run lint && npm run format:check && npm test`. *Končano: vse zeleno.*

## Frontend (skill `testi-po-konvencijah`)

- [x] **T5** `prekliciRezervacijo(id)` v `src/api/rezervacije.js`.
- [x] **T6** Testi v `tests/mojeIzposoje.test.jsx`: nadomesti »gumba Prekliči ni« z `describe('preklic (US-13)')`
      (gumb le pri ODDANA; potrditev pred klicem; Nazaj brez klica; uspeh → Pretekle + obvestilo;
      napaka 409 v oknu). *Končano: novi testi padejo.*
- [x] **T7** `MojeIzposoje.jsx`: gumb *Prekliči* na kartici `ODDANA`, `PotrditvenoOkno`, lokalna
      posodobitev, obvestilo, napaka v oknu, osvežitev ob 409. *Končano: T6 zelen.*
- [x] **T8** `cd frontend && npm run lint && npm run format:check && npm test && npm run build`.

## Dokumentacija

- [x] **T9** Dokument 04: vrstica `PATCH /api/rezervacije/:id/preklic` brez »še ni izvedeno«.
- [x] **T10** Dokument 08: US-13 implementirana, sklic na `docs/specs/001-preklic-rezervacije/`.

## Oddaja

- [ ] **T11** Commit na veji `agent/agent-ready`, push, PR v `main` (potrdi uporabnik).
- [ ] **T12** CI zelen (lint, build, test); ročni pregled PR – uporabnik.
