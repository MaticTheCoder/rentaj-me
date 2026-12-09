// MCP strežnik Rentaj.me: orodja in viri, prek katerih agent kot tehnik uporablja aplikacijo.
// Vsako orodje kliče obstoječi REST API backenda (ustvariBackend); poslovna pravila (prehodi
// statusov, pravice) preverja backend, strežnik le validira vhod in skrajša odgovore.
import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { NapakaBackenda } from './backend.js';

export const STATUSI = ['ODDANA', 'ODOBRENA', 'ZAVRNJENA', 'PREKLICANA', 'IZDANA', 'VRNJENA'];

export const RAZLOGI = [
  'ZAMUJENA_IZPOSOJA',
  'NEPORAVNANA_POSKODBA',
  'OPREMA_V_OKVARI',
  'POTREBNA_ZA_VAJE',
  'NEUSTREZEN_NAMEN',
];

const idRezervacije = z
  .number()
  .int('ID rezervacije mora biti celo število.')
  .positive('ID rezervacije mora biti pozitiven.')
  .describe('ID rezervacije (polje id iz seznam_rezervacij).');

const datum = (opis) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum mora biti v obliki YYYY-MM-DD.')
    .describe(opis);

// --- Pretvorbe odgovorov backenda v kratko obliko za agenta ---

const oznakaKosa = (k) => `${k.naziv} (${k.inventarnaStevilka})`;
const oznakaUporabnika = (u) => `${u.ime} ${u.priimek} <${u.email}>, ${u.vloga}`;

function povzetekRezervacije(r) {
  return {
    id: r.id,
    status: r.status,
    od: r.od,
    do: r.do,
    namen: r.namen,
    dolgorocna: r.dolgorocna,
    uporabnik: r.uporabnik ? oznakaUporabnika(r.uporabnik) : undefined,
    kosi: r.kosi.map(oznakaKosa),
    zamujena: r.zamujena,
    dniZamude: r.dniZamude,
    steviloZamud: r.steviloZamud,
    steviloNeporavnanihPoskodb: r.steviloNeporavnanihPoskodb,
    razlogZavrnitve: r.razlogZavrnitve ?? undefined,
    komentarTehnika: r.komentarTehnika ?? undefined,
  };
}

const besedilo = (podatki) => ({
  content: [{ type: 'text', text: JSON.stringify(podatki, null, 2) }],
});

// Napaka za agenta: sporočilo backenda (in napake po poljih), da ve, kaj popraviti.
function napaka(sporocilo) {
  return { isError: true, content: [{ type: 'text', text: sporocilo }] };
}

// Ovije obdelavo orodja: NapakaBackenda postane berljiv rezultat z isError, ne izjema.
const varno = (obdelava) => async (argumenti) => {
  try {
    return await obdelava(argumenti);
  } catch (e) {
    if (!(e instanceof NapakaBackenda)) throw e;
    const polja = e.napake.map((n) => `\n- ${n.polje}: ${n.sporocilo}`).join('');
    return napaka(`Napaka backenda${e.status ? ` (HTTP ${e.status})` : ''}: ${e.message}${polja}`);
  }
};

// backend: { klic(pot, { metoda, telo }) } iz ustvariBackend.
export function ustvariStreznik(backend) {
  const streznik = new McpServer(
    { name: 'rentaj', title: 'Rentaj.me', version: '1.0.0' },
    {
      instructions:
        'Dostop do sistema za izposojo opreme Rentaj.me z vlogo tehnika. Pred odločitvami preberi ' +
        'vir rentaj://podatkovni-model (statusi, prehodi, razlogi zavrnitve). Rezervacijo odobri ' +
        'ali zavrni šele, ko si s podrobnosti_rezervacije preveril opozorila uporabnika.',
    },
  );

  // --- Branje ---

  streznik.registerTool(
    'seznam_rezervacij',
    {
      title: 'Seznam rezervacij',
      description:
        'Vrne rezervacije vseh uporabnikov z uporabnikom, kosi, terminom, namenom in opozorili ' +
        '(steviloZamud, steviloNeporavnanihPoskodb). Filtriraj po statusu (npr. ODDANA = čakajo na ' +
        'odobritev, razvrščene od najstarejše) ali z zamujene=true (izdane s potečenim rokom, od ' +
        'največje zamude). Brez filtra vrne vse rezervacije.',
      inputSchema: {
        status: z.enum(STATUSI).optional().describe('Samo rezervacije s tem statusom.'),
        zamujene: z
          .boolean()
          .optional()
          .describe('true: samo zamujene izposoje. Ni mogoče združiti s status.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    varno(async ({ status, zamujene }) => {
      if (status && zamujene) {
        return napaka(
          'Parametrov status in zamujene ni mogoče združiti (zamujene so vedno IZDANA).',
        );
      }
      const parametri = new URLSearchParams();
      if (status) parametri.set('status', status);
      if (zamujene) parametri.set('zamujene', 'true');
      const rezervacije = await backend.klic(`/api/rezervacije?${parametri}`);
      return besedilo({
        stevilo: rezervacije.length,
        rezervacije: rezervacije.map(povzetekRezervacije),
      });
    }),
  );

  streznik.registerTool(
    'podrobnosti_rezervacije',
    {
      title: 'Podrobnosti rezervacije z opozorili',
      description:
        'Vrne eno rezervacijo (kosi s trenutnim stanjem, termin, namen, status) in opozorila za ' +
        'njenega uporabnika: seznam njegovih zamujenih izposoj in neporavnanih poškodb. Uporabi ' +
        'pred odobritvijo ali zavrnitvijo, da odločitev in razlog utemeljiš.',
      inputSchema: { id: idRezervacije },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    varno(async ({ id }) => {
      const [rezervacija, opozorila] = await Promise.all([
        backend.klic(`/api/rezervacije/${id}`),
        backend.klic(`/api/rezervacije/${id}/opozorila`),
      ]);
      return besedilo({
        ...povzetekRezervacije(rezervacija),
        kosi: rezervacija.kosi.map((k) => ({
          id: k.id,
          oznaka: oznakaKosa(k),
          trenutnoStanje: k.trenutnoStanje,
        })),
        opozorila: {
          zamujeneIzposoje: opozorila.zamujene.map((zamujena) => ({
            rezervacijaId: zamujena.id,
            od: zamujena.od,
            do: zamujena.do,
            dniZamude: zamujena.dniZamude,
            kosi: zamujena.kosi.map(oznakaKosa),
          })),
          neporavnanePoskodbe: opozorila.poskodbe.map((p) => ({
            id: p.id,
            opis: p.opis,
            ustvarjeno: p.ustvarjeno,
            rezervacijaId: p.rezervacijaId,
            kos: p.kos ? oznakaKosa(p.kos) : undefined,
          })),
        },
      });
    }),
  );

  streznik.registerTool(
    'poisci_opremo',
    {
      title: 'Iskanje opreme',
      description:
        'Poišče kose opreme po nazivu ali inventarni številki (delno ujemanje, ne razlikuje velikih ' +
        'in malih črk) in/ali po kategoriji. Vrne id, inventarno številko, naziv, kategorijo, status ' +
        '(NA_VOLJO, V_OKVARI, UMAKNJEN) in trenutno stanje. id uporabi v zasedenost_kosa.',
      inputSchema: {
        iskanje: z
          .string()
          .trim()
          .max(100)
          .optional()
          .describe('Del naziva ali inventarne številke, npr. "arduino" ali "A-01".'),
        kategorija: z.string().trim().max(100).optional().describe('Del naziva kategorije.'),
        vkljuciUmaknjene: z
          .boolean()
          .default(false)
          .describe('true: tudi umaknjeni kosi (inventar).'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    varno(async ({ iskanje, kategorija, vkljuciUmaknjene }) => {
      const kosi = await backend.klic(`/api/oprema${vkljuciUmaknjene ? '?vsi=true' : ''}`);
      const vsebuje = (niz, del) => !del || niz.toLowerCase().includes(del.toLowerCase());
      const zadetki = kosi.filter(
        (k) =>
          (vsebuje(k.naziv, iskanje) || vsebuje(k.inventarnaStevilka, iskanje)) &&
          vsebuje(k.kategorija.naziv, kategorija),
      );
      return besedilo({
        stevilo: zadetki.length,
        kosi: zadetki.map((k) => ({
          id: k.id,
          inventarnaStevilka: k.inventarnaStevilka,
          naziv: k.naziv,
          kategorija: k.kategorija.naziv,
          status: k.status,
          trenutnoStanje: k.trenutnoStanje,
        })),
      });
    }),
  );

  streznik.registerTool(
    'zasedenost_kosa',
    {
      title: 'Zasedenost kosa opreme',
      description:
        'Vrne obdobja {od, do}, ko je kos zaseden (rezervacije ODDANA, ODOBRENA, IZDANA), ki se ' +
        'prekrivajo z obdobjem od–do. Prazen seznam pomeni, da je kos v celotnem obdobju prost. ' +
        'Obdobje je lahko dolgo največ 366 dni.',
      inputSchema: {
        kosId: z.number().int().positive().describe('id kosa iz poisci_opremo.'),
        od: datum('Prvi dan obdobja, YYYY-MM-DD.'),
        do: datum('Zadnji dan obdobja (vključen), YYYY-MM-DD.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    varno(async ({ kosId, od, do: doDne }) => {
      if (doDne < od) return napaka('Datum "do" ne sme biti pred "od".');
      const parametri = new URLSearchParams({ od, do: doDne });
      const zasedeno = await backend.klic(`/api/oprema/${kosId}/zasedenost?${parametri}`);
      return besedilo({ kosId, od, do: doDne, prost: zasedeno.length === 0, zasedeno });
    }),
  );

  // --- Pisanje ---

  streznik.registerTool(
    'odobri_rezervacijo',
    {
      title: 'Odobri rezervacijo',
      description:
        'Odobri oddano rezervacijo (ODDANA → ODOBRENA); uporabnik lahko nato opremo prevzame. ' +
        'Deluje le za status ODDANA, sicer vrne napako 409. Pred tem preveri opozorila s ' +
        'podrobnosti_rezervacije – odobritev uporabnika z zamudo ali poškodbo je mogoča, a jo utemelji.',
      inputSchema: { id: idRezervacije },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    varno(async ({ id }) => {
      const r = await backend.klic(`/api/rezervacije/${id}/odobritev`, { metoda: 'PATCH' });
      return besedilo({
        sporocilo: `Rezervacija ${id} je odobrena.`,
        rezervacija: povzetekRezervacije(r),
      });
    }),
  );

  streznik.registerTool(
    'zavrni_rezervacijo',
    {
      title: 'Zavrni rezervacijo',
      description:
        'Zavrne oddano rezervacijo (ODDANA → ZAVRNJENA) z obveznim razlogom in neobveznim ' +
        'komentarjem, ki ga uporabnik vidi na strani Moje izposoje. Termin se sprosti. Zavrnitev je ' +
        'končna in je ni mogoče razveljaviti. Razlogi: ZAMUJENA_IZPOSOJA (ima zamujeno izposojo), ' +
        'NEPORAVNANA_POSKODBA (ima nerazrešeno poškodbo), OPREMA_V_OKVARI, POTREBNA_ZA_VAJE, ' +
        'NEUSTREZEN_NAMEN.',
      inputSchema: {
        id: idRezervacije,
        razlog: z.enum(RAZLOGI).describe('Razlog zavrnitve (glej rentaj://podatkovni-model).'),
        komentar: z
          .string()
          .trim()
          .max(500, 'Komentar je lahko dolg največ 500 znakov.')
          .optional()
          .describe(
            'Pojasnilo za uporabnika v slovenščini, vikanje, npr. kaj mora najprej urediti.',
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    varno(async ({ id, razlog, komentar }) => {
      const r = await backend.klic(`/api/rezervacije/${id}/zavrnitev`, {
        metoda: 'PATCH',
        telo: { razlogZavrnitve: razlog, komentarTehnika: komentar || null },
      });
      return besedilo({
        sporocilo: `Rezervacija ${id} je zavrnjena.`,
        rezervacija: povzetekRezervacije(r),
      });
    }),
  );

  // --- Viri ---

  streznik.registerResource(
    'podatkovni-model',
    'rentaj://podatkovni-model',
    {
      title: 'Podatkovni model in pravila Rentaj.me',
      description:
        'Entitete, statusi rezervacij in dovoljeni prehodi, razlogi zavrnitve, opozorila, pravila ' +
        'izposoje po vlogah in oblika datumov. Preberi pred odločanjem o rezervacijah.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text: await readFile(new URL('./viri/podatkovni-model.md', import.meta.url), 'utf8'),
        },
      ],
    }),
  );

  streznik.registerResource(
    'kategorije',
    'rentaj://kategorije',
    {
      title: 'Kategorije opreme',
      description: 'Trenutni seznam kategorij opreme iz aplikacije (id, naziv, opis).',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(await backend.klic('/api/kategorije'), null, 2),
        },
      ],
    }),
  );

  return streznik;
}
