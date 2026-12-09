// Odjemalec za REST API backenda Rentaj.me. Prijavi se prek obstoječe prijave
// (POST /api/auth/prijava, ADR-0008), piškotek z JWT hrani v pomnilniku in ga pošilja ob vsakem
// klicu. Ko seja poteče (401), se enkrat znova prijavi in klic ponovi.
export class NapakaBackenda extends Error {
  // status: HTTP status (0, če backend ni dosegljiv); napake: [{ polje, sporocilo }] pri 400.
  constructor(sporocilo, status = 0, napake = []) {
    super(sporocilo);
    this.name = 'NapakaBackenda';
    this.status = status;
    this.napake = napake;
  }
}

async function preberiJson(odgovor) {
  const besedilo = await odgovor.text();
  if (!besedilo) return null;
  try {
    return JSON.parse(besedilo);
  } catch {
    return null;
  }
}

// Set-Cookie → vrednost za glavo Cookie (le ime=vrednost, brez atributov).
function piskotekIzOdgovora(odgovor) {
  const glave = odgovor.headers.getSetCookie?.() ?? [odgovor.headers.get('set-cookie')];
  return glave
    .filter(Boolean)
    .map((g) => g.split(';')[0])
    .join('; ');
}

// ustvariBackend({ url, email, geslo, vloga: 'TEHNIK' }) → { klic(pot, { metoda, telo }) }.
// vloga: račun mora imeti to vlogo, sicer prijava vrže napako (agent ne sme delati kot admin).
export function ustvariBackend({ url, email, geslo, vloga = 'TEHNIK', fetch = globalThis.fetch }) {
  let piskotek = null;

  async function poslji(pot, { metoda = 'GET', telo } = {}) {
    const glave = {};
    if (piskotek) glave.Cookie = piskotek;
    if (telo !== undefined) glave['Content-Type'] = 'application/json';
    try {
      return await fetch(`${url}${pot}`, {
        method: metoda,
        headers: glave,
        body: telo === undefined ? undefined : JSON.stringify(telo),
      });
    } catch (napaka) {
      throw new NapakaBackenda(
        `Backend Rentaj.me na ${url} ni dosegljiv (${napaka.cause?.code ?? napaka.message}). ` +
          'Preveri, ali teče (docker compose up -d) in ali je RENTAJ_API_URL pravilen.',
      );
    }
  }

  async function prijava() {
    piskotek = null;
    const odgovor = await poslji('/api/auth/prijava', { metoda: 'POST', telo: { email, geslo } });
    const podatki = await preberiJson(odgovor);
    if (!odgovor.ok) {
      throw new NapakaBackenda(
        `Prijava računa ${email} ni uspela: ${podatki?.sporocilo ?? `HTTP ${odgovor.status}`}. ` +
          'Preveri RENTAJ_AGENT_EMAIL in RENTAJ_AGENT_GESLO.',
        odgovor.status,
      );
    }
    if (podatki?.vloga !== vloga) {
      throw new NapakaBackenda(
        `Račun ${email} ima vlogo ${podatki?.vloga}, MCP strežnik pa potrebuje vlogo ${vloga}.`,
        403,
      );
    }
    piskotek = piskotekIzOdgovora(odgovor);
  }

  async function klic(pot, moznosti = {}, ponovi = true) {
    if (!piskotek) await prijava();
    const odgovor = await poslji(pot, moznosti);

    if (odgovor.status === 401 && ponovi) {
      await prijava();
      return klic(pot, moznosti, false);
    }

    const podatki = await preberiJson(odgovor);
    if (!odgovor.ok) {
      throw new NapakaBackenda(
        podatki?.sporocilo ?? `Backend je vrnil HTTP ${odgovor.status}.`,
        odgovor.status,
        podatki?.napake ?? [],
      );
    }
    return podatki;
  }

  return { klic, prijava };
}
