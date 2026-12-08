---
name: nov-adr
description: Zapis nove arhitekturne odločitve (ADR) v docs/adr/ po predlogi MADR, ki jo uporablja projekt. Uporabi, ko uporabnik prosi za ADR, ko načrt (plan.md) uvede novo tehnologijo, vzorec, knjižnico ali spremeni obstoječo odločitev (npr. ADR-0007, ADR-0013), ali ko je treba utemeljiti, zakaj je nekaj narejeno drugače kot sicer v projektu.
---

# Nov ADR

1. **Preveri, ali odločitev že obstaja.** `ls docs/adr/` in preberi ADR-je s sorodno temo.
   Če nova odločitev spreminja obstoječo, piši nov ADR, ki jo nadomesti (korak 5) – sprejetega
   ADR-ja vsebinsko ne spreminjaj.
2. **Številka in ime.** Naslednja zaporedna številka, štirimestna:
   `ls docs/adr | grep -E '^[0-9]{4}' | sort | tail -1`. Ime: `NNNN-kratek-opis-s-pomisljaji.md`
   (male črke, brez šumnikov, npr. `0014-preklic-le-oddanih-rezervacij.md`).
3. **Vsebina.** Kopiraj `docs/adr/adr-template.md` in izpolni vse razdelke; komentar z navodili
   na koncu odstrani.
   - Naslov: rešen problem in izbrana rešitev v enem stavku.
   - Status `predlagano`, dokler uporabnik ne potrdi; nato `sprejeto`. Datum `LLLL-MM-DD`.
   - Kontekst: 2–3 stavki ali vprašanje; omeni zgodbo (US-xx) ali dokument, iz katerega izhaja.
   - Vsaj dve obravnavani možnosti, ena naj bo realna alternativa (ne slamnati mož).
   - Odločitev: **zakaj** ta možnost, ne le katera.
   - Posledice: dobre in slabe; slabe so obvezne.
4. **Povezave.** Če odločitev vpliva na dokumente 03 ali 04, tam dodaj sklic `(ADR-NNNN)`.
   V kodi na mestu, ki odločitev izvaja, dodaj komentar s sklicem (vzorec: `// ADR-0013`).
5. **Nadomeščanje.** Novi ADR: `Nadomešča: [ADR-XXXX](XXXX-….md)`. Staremu spremeni **samo**
   vrstico statusa v `nadomeščeno z [ADR-NNNN](NNNN-….md)`.

Končano: datoteka v `docs/adr/` z vsemi razdelki, brez oznak `{…}` iz predloge, in uporabnik je
status potrdil ali pustil `predlagano`.
