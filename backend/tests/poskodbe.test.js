import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { terminIzDatumov } from '../src/utils/datumi.js';
import { api, ustvariKos, ustvariRezervacijo, ustvariUporabnika } from './pomocniki.js';

// Fiksen »zdaj«: 12. 11. 2026 ob 10.00 v Ljubljani.
const ZDAJ = new Date('2026-11-12T09:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(ZDAJ);
});
afterEach(() => vi.useRealTimers());

let tehnik;
beforeEach(async () => {
  tehnik = await ustvariUporabnika({ vloga: 'TEHNIK' });
});

const NE_TEHNIKI = ['STUDENT', 'ASISTENT', 'PROFESOR', 'ADMIN'];

const seznam = (iskalni = '', piskotek = tehnik.piskotek) =>
  api().get(`/api/poskodbe${iskalni}`).set('Cookie', piskotek);

const razresi = (id, piskotek = tehnik.piskotek) =>
  api().patch(`/api/poskodbe/${id}/razresitev`).set('Cookie', piskotek);

// Vrnjena rezervacija z zapisom o poškodbi na edini postavki.
async function poskodba(
  uporabnik,
  { razresen = false, opis = 'Zlomljen priključek', ustvarjeno } = {},
) {
  const kos = await ustvariKos();
  const r = await ustvariRezervacijo({
    uporabnikId: uporabnik.uporabnik.id,
    kosi: [kos],
    status: 'VRNJENA',
    ...terminIzDatumov('2026-10-01', '2026-10-03'),
  });
  const zapis = await prisma.zapisPoskodbe.create({
    data: {
      postavkaId: r.postavke[0].id,
      opis,
      razresen,
      razresenoOb: razresen ? new Date('2026-11-01T10:00:00Z') : null,
      ...(ustvarjeno && { ustvarjeno }),
    },
  });
  return { zapis, kos, rezervacija: r };
}

const zapisVBazi = (id) => prisma.zapisPoskodbe.findUnique({ where: { id } });

describe('seznam poškodb (US-15)', () => {
  it('razresen=false vrne le nerazrešene zapise z uporabnikom, kosom, datumom in opisom', async () => {
    const ana = await ustvariUporabnika();
    const { zapis, kos, rezervacija } = await poskodba(ana, { opis: 'Počen zaslon' });
    await poskodba(ana, { razresen: true });

    const odgovor = await seznam('?razresen=false');

    expect(odgovor.status).toBe(200);
    expect(odgovor.body).toEqual([
      {
        id: zapis.id,
        opis: 'Počen zaslon',
        razresen: false,
        ustvarjeno: zapis.ustvarjeno.toISOString(),
        razresenoOb: null,
        rezervacijaId: rezervacija.id,
        kos: { id: kos.id, naziv: kos.naziv, inventarnaStevilka: kos.inventarnaStevilka },
        uporabnik: {
          id: ana.uporabnik.id,
          ime: ana.uporabnik.ime,
          priimek: ana.uporabnik.priimek,
          email: ana.uporabnik.email,
        },
      },
    ]);
  });

  it('razresen=true vrne le razrešene zapise z datumom razrešitve', async () => {
    const ana = await ustvariUporabnika();
    await poskodba(ana);
    const { zapis } = await poskodba(ana, { razresen: true });

    const odgovor = await seznam('?razresen=true');

    expect(odgovor.status).toBe(200);
    expect(odgovor.body).toHaveLength(1);
    expect(odgovor.body[0]).toMatchObject({
      id: zapis.id,
      razresen: true,
      razresenoOb: '2026-11-01T10:00:00.000Z',
    });
  });

  it('brez filtra vrne vse zapise, od najnovejšega', async () => {
    const ana = await ustvariUporabnika();
    const stara = await poskodba(ana, { ustvarjeno: new Date('2026-10-01T10:00:00Z') });
    const nova = await poskodba(ana, { ustvarjeno: new Date('2026-11-05T10:00:00Z') });
    const razresena = await poskodba(ana, {
      razresen: true,
      ustvarjeno: new Date('2026-10-20T10:00:00Z'),
    });

    const odgovor = await seznam();

    expect(odgovor.status).toBe(200);
    expect(odgovor.body.map((p) => p.id)).toEqual([
      nova.zapis.id,
      razresena.zapis.id,
      stara.zapis.id,
    ]);
  });

  it('neveljaven filter vrne 400', async () => {
    const odgovor = await seznam('?razresen=da');

    expect(odgovor.status).toBe(400);
    expect(odgovor.body.napake[0].polje).toBe('razresen');
  });

  it.each(NE_TEHNIKI)('vloga %s dobi 403', async (vloga) => {
    const drug = await ustvariUporabnika({ vloga });

    const odgovor = await seznam('', drug.piskotek);

    expect(odgovor.status).toBe(403);
    expect(odgovor.body.sporocilo).toBe('Za to dejanje nimate pravic.');
  });

  it('brez prijave vrne 401', async () => {
    expect((await api().get('/api/poskodbe')).status).toBe(401);
  });
});

describe('razrešitev poškodbe (US-15)', () => {
  it('nastavi razresen in razresenoOb na trenutni čas', async () => {
    const ana = await ustvariUporabnika();
    const { zapis } = await poskodba(ana);

    const odgovor = await razresi(zapis.id);

    expect(odgovor.status).toBe(200);
    expect(odgovor.body).toMatchObject({
      id: zapis.id,
      razresen: true,
      razresenoOb: ZDAJ.toISOString(),
      opis: zapis.opis,
      uporabnik: { id: ana.uporabnik.id },
    });
    const vBazi = await zapisVBazi(zapis.id);
    expect(vBazi.razresen).toBe(true);
    expect(vBazi.razresenoOb).toEqual(ZDAJ);
    expect(vBazi.opis).toBe(zapis.opis);
    expect(vBazi.ustvarjeno).toEqual(zapis.ustvarjeno);
  });

  it('opozorilo pri oddanih izgine šele, ko so razrešene vse poškodbe uporabnika', async () => {
    const ana = await ustvariUporabnika();
    const prva = await poskodba(ana);
    const druga = await poskodba(ana);
    await ustvariRezervacijo({
      uporabnikId: ana.uporabnik.id,
      kosi: [await ustvariKos()],
      ...terminIzDatumov('2026-11-20', '2026-11-21'),
    });
    const stevec = async () =>
      (await api().get('/api/rezervacije?status=ODDANA').set('Cookie', tehnik.piskotek)).body[0]
        .steviloNeporavnanihPoskodb;

    expect(await stevec()).toBe(2);
    await razresi(prva.zapis.id);
    expect(await stevec()).toBe(1);
    await razresi(druga.zapis.id);
    expect(await stevec()).toBe(0);
  });

  it('razrešena poškodba ni več med opozorili rezervacije', async () => {
    const ana = await ustvariUporabnika();
    const { zapis } = await poskodba(ana);
    const oddana = await ustvariRezervacijo({
      uporabnikId: ana.uporabnik.id,
      kosi: [await ustvariKos()],
      ...terminIzDatumov('2026-11-20', '2026-11-21'),
    });
    await razresi(zapis.id);

    const odgovor = await api()
      .get(`/api/rezervacije/${oddana.id}/opozorila`)
      .set('Cookie', tehnik.piskotek);

    expect(odgovor.body.poskodbe).toEqual([]);
  });

  it('ponovna razrešitev vrne 409 in ne spremeni datuma razrešitve', async () => {
    const ana = await ustvariUporabnika();
    const { zapis } = await poskodba(ana, { razresen: true });

    const odgovor = await razresi(zapis.id);

    expect(odgovor.status).toBe(409);
    expect(odgovor.body.sporocilo).toBe('Poškodba je že razrešena.');
    expect((await zapisVBazi(zapis.id)).razresenoOb).toEqual(new Date('2026-11-01T10:00:00Z'));
  });

  it('razrešen zapis ostane viden in ga ni mogoče izbrisati', async () => {
    const ana = await ustvariUporabnika();
    const { zapis } = await poskodba(ana);
    await razresi(zapis.id);

    const brisanje = await api().delete(`/api/poskodbe/${zapis.id}`).set('Cookie', tehnik.piskotek);

    expect(brisanje.status).toBe(404);
    expect(await zapisVBazi(zapis.id)).not.toBeNull();
    expect((await seznam('?razresen=true')).body.map((p) => p.id)).toEqual([zapis.id]);
  });

  it('neobstoječ zapis vrne 404', async () => {
    const odgovor = await razresi(999999);

    expect(odgovor.status).toBe(404);
    expect(odgovor.body.sporocilo).toBe('Zapis o poškodbi ne obstaja.');
  });

  it('neveljaven id vrne 400', async () => {
    expect((await razresi('abc')).status).toBe(400);
  });

  it.each(NE_TEHNIKI)('vloga %s dobi 403 in zapis ostane nerazrešen', async (vloga) => {
    const drug = await ustvariUporabnika({ vloga });
    const { zapis } = await poskodba(await ustvariUporabnika());

    const odgovor = await razresi(zapis.id, drug.piskotek);

    expect(odgovor.status).toBe(403);
    const vBazi = await zapisVBazi(zapis.id);
    expect(vBazi.razresen).toBe(false);
    expect(vBazi.razresenoOb).toBeNull();
  });

  it('brez prijave vrne 401', async () => {
    const { zapis } = await poskodba(await ustvariUporabnika());

    expect((await api().patch(`/api/poskodbe/${zapis.id}/razresitev`)).status).toBe(401);
    expect((await zapisVBazi(zapis.id)).razresen).toBe(false);
  });
});
