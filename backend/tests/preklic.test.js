import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { terminIzDatumov } from '../src/utils/datumi.js';
import {
  api,
  ustvariKos,
  ustvariPravila,
  ustvariRezervacijo,
  ustvariUporabnika,
} from './pomocniki.js';

// Fiksen »danes« (10. 11. 2026), da so termini v testih stabilni.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T09:00:00Z'));
});
afterEach(() => vi.useRealTimers());

let student;
let kos;
beforeEach(async () => {
  student = await ustvariUporabnika({ vloga: 'STUDENT' });
  kos = await ustvariKos();
});

const rezervacija = (status = 'ODDANA', lastnik = student) =>
  ustvariRezervacijo({
    uporabnikId: lastnik.uporabnik.id,
    kosi: [kos],
    status,
    ...terminIzDatumov('2026-11-20', '2026-11-22'),
  });

const preklici = (id, piskotek = student.piskotek) =>
  api().patch(`/api/rezervacije/${id}/preklic`).set('Cookie', piskotek);

const statusVBazi = async (id) => (await prisma.rezervacija.findUnique({ where: { id } })).status;

describe('preklic oddane rezervacije (US-13)', () => {
  it('lastnik prekliče oddano rezervacijo', async () => {
    const r = await rezervacija();

    const odgovor = await preklici(r.id);

    expect(odgovor.status).toBe(200);
    expect(odgovor.body).toMatchObject({
      id: r.id,
      status: 'PREKLICANA',
      od: '2026-11-20',
      do: '2026-11-22',
      kosi: [{ id: kos.id, inventarnaStevilka: kos.inventarnaStevilka }],
    });
    expect(await statusVBazi(r.id)).toBe('PREKLICANA');
  });

  it('preklic ne spremeni obdelalId, razloga ali komentarja', async () => {
    const r = await rezervacija();
    await preklici(r.id);

    const shranjena = await prisma.rezervacija.findUnique({ where: { id: r.id } });
    expect(shranjena).toMatchObject({
      obdelalId: null,
      razlogZavrnitve: null,
      komentarTehnika: null,
    });
  });

  for (const vloga of ['ASISTENT', 'PROFESOR']) {
    it(`preklic lastne rezervacije deluje tudi za vlogo ${vloga}`, async () => {
      const izposojevalec = await ustvariUporabnika({ vloga });
      const r = await rezervacija('ODDANA', izposojevalec);

      const odgovor = await preklici(r.id, izposojevalec.piskotek);

      expect(odgovor.status).toBe(200);
      expect(await statusVBazi(r.id)).toBe('PREKLICANA');
    });
  }
});

describe('preklic sprosti termin (US-13, kriterij 3)', () => {
  it('kos v koledarju zasedenosti ni več zaseden', async () => {
    const r = await rezervacija();
    const zasedenost = () =>
      api()
        .get(`/api/oprema/${kos.id}/zasedenost?od=2026-11-01&do=2026-11-30`)
        .set('Cookie', student.piskotek);

    expect((await zasedenost()).body).toEqual([{ od: '2026-11-20', do: '2026-11-22' }]);
    await preklici(r.id);
    expect((await zasedenost()).body).toEqual([]);
  });

  it('isti kos je v istem terminu mogoče znova rezervirati', async () => {
    await ustvariPravila();
    const drugi = await ustvariUporabnika({ vloga: 'STUDENT' });
    const r = await rezervacija();
    const oddaj = () =>
      api()
        .post('/api/rezervacije')
        .set('Cookie', drugi.piskotek)
        .send({ kosi: [kos.id], od: '2026-11-21', do: '2026-11-22', namen: 'Projekt' });

    expect((await oddaj()).status).toBe(409);
    await preklici(r.id);
    expect((await oddaj()).status).toBe(201);
  });
});

describe('preklic – dostop in napačno stanje (US-13, kriterij 4)', () => {
  it('tuja rezervacija vrne 403 in se ne spremeni', async () => {
    const drugi = await ustvariUporabnika({ vloga: 'STUDENT' });
    const r = await rezervacija();

    const odgovor = await preklici(r.id, drugi.piskotek);

    expect(odgovor.status).toBe(403);
    expect(odgovor.body.sporocilo).toBe('Preklicati je mogoče le lastno rezervacijo.');
    expect(await statusVBazi(r.id)).toBe('ODDANA');
  });

  it('tuja rezervacija v drugem statusu vrne 403, ne 409 (ne razkrije statusa)', async () => {
    const drugi = await ustvariUporabnika({ vloga: 'STUDENT' });
    const r = await rezervacija('ODOBRENA');

    expect((await preklici(r.id, drugi.piskotek)).status).toBe(403);
  });

  for (const status of ['ODOBRENA', 'IZDANA', 'VRNJENA', 'ZAVRNJENA', 'PREKLICANA']) {
    it(`rezervacija s statusom ${status} vrne 409 in se ne spremeni`, async () => {
      const r = await rezervacija(status);

      const odgovor = await preklici(r.id);

      expect(odgovor.status).toBe(409);
      expect(odgovor.body.sporocilo).toMatch(/ni mogoče spremeniti v »Preklicana«/);
      expect(await statusVBazi(r.id)).toBe(status);
    });
  }

  it('drugi preklic iste rezervacije vrne 409 (ponovna aktivacija ni mogoča)', async () => {
    const r = await rezervacija();
    expect((await preklici(r.id)).status).toBe(200);
    expect((await preklici(r.id)).status).toBe(409);
  });

  for (const vloga of ['TEHNIK', 'ADMIN']) {
    it(`vloga ${vloga} ne more preklicati rezervacije (403)`, async () => {
      const osebje = await ustvariUporabnika({ vloga });
      const r = await rezervacija();

      expect((await preklici(r.id, osebje.piskotek)).status).toBe(403);
      expect(await statusVBazi(r.id)).toBe('ODDANA');
    });
  }

  it('brez prijave vrne 401', async () => {
    const r = await rezervacija();
    expect((await api().patch(`/api/rezervacije/${r.id}/preklic`)).status).toBe(401);
  });

  it('neobstoječa rezervacija vrne 404', async () => {
    const odgovor = await preklici(9999);
    expect(odgovor.status).toBe(404);
    expect(odgovor.body.sporocilo).toBe('Rezervacija ne obstaja.');
  });

  it('neveljaven id vrne 400', async () => {
    expect((await preklici('abc')).status).toBe(400);
  });
});
