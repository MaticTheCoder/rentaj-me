// Ustvari ločen uporabniški račun za agenta (vloga TEHNIK) prek obstoječega API-ja
// administratorja (POST /api/uporabniki, US-18). Poverilnice se preberejo iz okolja:
//
//   RENTAJ_API_URL         naslov backenda (privzeto http://localhost:3000)
//   RENTAJ_ADMIN_EMAIL     račun administratorja, ki ustvari agenta
//   RENTAJ_ADMIN_GESLO
//   RENTAJ_AGENT_EMAIL     račun agenta (isti kot za MCP strežnik)
//   RENTAJ_AGENT_GESLO     vsaj 8 znakov
//
// Če račun že obstaja, skripta to sporoči in se konča brez napake.
import { NapakaBackenda, ustvariBackend } from '../src/backend.js';
import { preberiNastavitve } from '../src/nastavitve.js';

try {
  const agent = preberiNastavitve();
  if (!process.env.RENTAJ_ADMIN_EMAIL || !process.env.RENTAJ_ADMIN_GESLO) {
    throw new Error('Nastavi RENTAJ_ADMIN_EMAIL in RENTAJ_ADMIN_GESLO (račun administratorja).');
  }
  const admin = ustvariBackend({
    url: agent.url,
    email: process.env.RENTAJ_ADMIN_EMAIL,
    geslo: process.env.RENTAJ_ADMIN_GESLO,
    vloga: 'ADMIN',
  });

  try {
    const uporabnik = await admin.klic('/api/uporabniki', {
      metoda: 'POST',
      telo: {
        ime: 'Agent',
        priimek: 'MCP',
        email: agent.email,
        vloga: 'TEHNIK',
        geslo: agent.geslo,
      },
    });
    console.log(`Ustvarjen račun agenta ${uporabnik.email} (id ${uporabnik.id}, vloga TEHNIK).`);
  } catch (napaka) {
    if (!(napaka instanceof NapakaBackenda) || napaka.status !== 409) throw napaka;
    console.log(`Račun ${agent.email} že obstaja – nič ni spremenjeno.`);
  }

  // Preveri, da se agent s temi poverilnicami prijavi (in da ima vlogo TEHNIK).
  await ustvariBackend(agent).prijava();
  console.log('Prijava agenta deluje.');
} catch (napaka) {
  console.error(napaka.message);
  if (napaka.napake?.length) {
    for (const { polje, sporocilo } of napaka.napake) console.error(`- ${polje}: ${sporocilo}`);
  }
  process.exit(1);
}
