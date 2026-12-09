# Naloge 002: Razrešitev poškodbe

Iz [plan.md](plan.md). Vsaka naloga ima merilo »končano«. Po vsaki skupini: lint + testi v
spremenjenem delu (AGENTS.md, »Pravilo pred oddajo«).

## Backend (skill `nova-api-tocka`, `testi-po-konvencijah`)

- [x] **T1** Test najprej: `backend/tests/poskodbe.test.js` z vsemi primeri iz plana (kriteriji
      1–5). *Končano: testi obstajajo in padejo (vir ne obstaja → 404).*
- [x] **T2** `services/poskodbe.js`: `seznamPoskodb`, `razresiPoskodbo` (pogojni `updateMany`).
      *Končano: funkciji izvoženi, komentar z US-15.*
- [x] **T3** `routes/poskodbe.js` (`TEHNIK`, `filterShema`, `idShema`) in priklop v
      `routes/index.js`. *Končano: T1 zelen.*
- [x] **T4** `cd backend && npm run lint && npm run format:check && npm test`. *Končano: vse zeleno.*

## Frontend (skill `testi-po-konvencijah`)

- [x] **T5** `src/api/poskodbe.js`: `seznamPoskodb`, `razresiPoskodbo`.
- [x] **T6** Testi `tests/poskodbe.test.jsx` (prikaz, potrditev, Nazaj, uspeh → Razrešene +
      obvestilo, napaka 409, dostop, meni). *Končano: novi testi padejo.*
- [x] **T7** `TehnikPoskodbe.jsx`, pot v `poti.jsx`, povezava v meniju tehnika (`auth/vloge.js`).
      *Končano: T6 zelen.*
- [x] **T8** `cd frontend && npm run lint && npm run format:check && npm test && npm run build`.

## Dokumentacija

- [x] **T9** Dokument 04: vrstici za `/api/poskodbe`.
- [x] **T10** Dokument 08: US-15 implementirana. Dokument 03: odstrani »P-15«.

## Oddaja

- [ ] **T11** Commit na veji `feat/razresitev-poskodbe`, push, PR v `main` (potrdi uporabnik).
- [ ] **T12** CI zelen (lint, build, test); ročni pregled PR – uporabnik.
