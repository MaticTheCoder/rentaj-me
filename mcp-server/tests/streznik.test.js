import { describe, expect, it } from 'vitest';
import { RAZLOGI } from '../src/streznik.js';
import { json, klici, kos, povezi, rezervacija, vsebina } from './pomocniki.js';

describe('seznam orodij in virov', () => {
  it('ponudi 4 orodja za branje in 2 za pisanje, z opisi in anotacijami', async () => {
    const { odjemalec } = await povezi();
    const { tools } = await odjemalec.listTools();

    const poImenu = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(Object.keys(poImenu).sort()).toEqual([
      'odobri_rezervacijo',
      'podrobnosti_rezervacije',
      'poisci_opremo',
      'seznam_rezervacij',
      'zasedenost_kosa',
      'zavrni_rezervacijo',
    ]);
    for (const ime of [
      'seznam_rezervacij',
      'podrobnosti_rezervacije',
      'poisci_opremo',
      'zasedenost_kosa',
    ]) {
      expect(poImenu[ime].annotations.readOnlyHint).toBe(true);
    }
    expect(poImenu.odobri_rezervacijo.annotations.readOnlyHint).toBe(false);
    expect(poImenu.zavrni_rezervacijo.annotations.destructiveHint).toBe(true);
    for (const t of tools) expect(t.description.length).toBeGreaterThan(50);
  });

  it('shema zavrnitve zahteva id in razlog iz naštevnega tipa', async () => {
    const { odjemalec } = await povezi();
    const { tools } = await odjemalec.listTools();
    const shema = tools.find((t) => t.name === 'zavrni_rezervacijo').inputSchema;

    expect(shema.required.sort()).toEqual(['id', 'razlog']);
    expect(shema.properties.razlog.enum).toEqual(RAZLOGI);
  });

  it('vira podatkovni model in kategorije', async () => {
    const { odjemalec } = await povezi({
      'GET /api/kategorije': () => [200, [{ id: 1, naziv: 'Mikrokrmilniki', opis: null }]],
    });

    const { resources } = await odjemalec.listResources();
    expect(resources.map((r) => r.uri).sort()).toEqual([
      'rentaj://kategorije',
      'rentaj://podatkovni-model',
    ]);

    const model = await odjemalec.readResource({ uri: 'rentaj://podatkovni-model' });
    expect(model.contents[0].mimeType).toBe('text/markdown');
    expect(model.contents[0].text).toContain('ODDANA ──odobritev');
    for (const razlog of RAZLOGI) expect(model.contents[0].text).toContain(razlog);

    const kategorije = await odjemalec.readResource({ uri: 'rentaj://kategorije' });
    expect(JSON.parse(kategorije.contents[0].text)).toEqual([
      { id: 1, naziv: 'Mikrokrmilniki', opis: null },
    ]);
  });
});

describe('seznam_rezervacij', () => {
  it('filtrira po statusu in vrne povzetek z opozorili', async () => {
    let iskalni;
    const { odjemalec } = await povezi({
      'GET /api/rezervacije': ({ iskalni: q }) => {
        iskalni = q;
        return [200, [rezervacija(5, { steviloZamud: 2 })]];
      },
    });

    const rezultat = await odjemalec.callTool({
      name: 'seznam_rezervacij',
      arguments: { status: 'ODDANA' },
    });

    expect(rezultat.isError).toBeFalsy();
    expect(iskalni.get('status')).toBe('ODDANA');
    expect(vsebina(rezultat)).toMatchObject({
      stevilo: 1,
      rezervacije: [
        {
          id: 5,
          uporabnik: 'Ana Novak <ana@rentaj.test>, STUDENT',
          kosi: ['Arduino Uno (A-001)'],
          steviloZamud: 2,
          steviloNeporavnanihPoskodb: 0,
        },
      ],
    });
  });

  it('zamujene=true pošlje parameter zamujene', async () => {
    let iskalni;
    const { odjemalec } = await povezi({
      'GET /api/rezervacije': ({ iskalni: q }) => ((iskalni = q), [200, []]),
    });
    await odjemalec.callTool({ name: 'seznam_rezervacij', arguments: { zamujene: true } });
    expect(iskalni.get('zamujene')).toBe('true');
  });

  it('status in zamujene skupaj: napaka brez klica backenda', async () => {
    const { odjemalec, fetch } = await povezi();
    const rezultat = await odjemalec.callTool({
      name: 'seznam_rezervacij',
      arguments: { status: 'IZDANA', zamujene: true },
    });
    expect(rezultat.isError).toBe(true);
    expect(klici(fetch)).toEqual([]);
  });

  it('neveljaven status zavrne validacija vhoda', async () => {
    const { odjemalec, fetch } = await povezi();
    const rezultat = await odjemalec.callTool({
      name: 'seznam_rezervacij',
      arguments: { status: 'NEKAJ' },
    });
    expect(rezultat.isError).toBe(true);
    expect(vsebina(rezultat)).toMatch(/status/);
    expect(klici(fetch)).toEqual([]);
  });
});

describe('podrobnosti_rezervacije', () => {
  it('združi rezervacijo in opozorila uporabnika', async () => {
    const { odjemalec } = await povezi({
      'GET /api/rezervacije/5': () => [
        200,
        rezervacija(5, {
          kosi: [{ ...kos(1, 'Arduino Uno', 'A-001'), trenutnoStanje: 'OBRABLJENO' }],
        }),
      ],
      'GET /api/rezervacije/5/opozorila': () => [
        200,
        {
          uporabnik: { id: 3 },
          zamujene: [
            {
              id: 2,
              od: '2026-11-01',
              do: '2026-11-03',
              dniZamude: 4,
              kosi: [kos(7, 'Kamera', 'K-007')],
            },
          ],
          poskodbe: [
            {
              id: 9,
              opis: 'Zlomljen priključek',
              ustvarjeno: '2026-10-05T10:00:00.000Z',
              rezervacijaId: 1,
              kos: kos(8, 'Senzor', 'S-008'),
            },
          ],
        },
      ],
    });

    const rezultat = await odjemalec.callTool({
      name: 'podrobnosti_rezervacije',
      arguments: { id: 5 },
    });

    expect(vsebina(rezultat)).toMatchObject({
      id: 5,
      kosi: [{ id: 1, oznaka: 'Arduino Uno (A-001)', trenutnoStanje: 'OBRABLJENO' }],
      opozorila: {
        zamujeneIzposoje: [{ rezervacijaId: 2, dniZamude: 4, kosi: ['Kamera (K-007)'] }],
        neporavnanePoskodbe: [{ id: 9, opis: 'Zlomljen priključek', kos: 'Senzor (S-008)' }],
      },
    });
  });

  it('neobstoječa rezervacija: sporočilo backenda kot napaka orodja', async () => {
    const { odjemalec } = await povezi({
      'GET /api/rezervacije/77': () => [404, { sporocilo: 'Rezervacija ne obstaja.' }],
      'GET /api/rezervacije/77/opozorila': () => [404, { sporocilo: 'Rezervacija ne obstaja.' }],
    });
    const rezultat = await odjemalec.callTool({
      name: 'podrobnosti_rezervacije',
      arguments: { id: 77 },
    });
    expect(rezultat.isError).toBe(true);
    expect(vsebina(rezultat)).toBe('Napaka backenda (HTTP 404): Rezervacija ne obstaja.');
  });

  it('id mora biti pozitivno celo število', async () => {
    const { odjemalec, fetch } = await povezi();
    for (const id of [0, -1, 1.5, '5']) {
      const rezultat = await odjemalec.callTool({
        name: 'podrobnosti_rezervacije',
        arguments: { id },
      });
      expect(rezultat.isError).toBe(true);
    }
    expect(klici(fetch)).toEqual([]);
  });
});

describe('poisci_opremo in zasedenost_kosa', () => {
  const KATALOG = [
    {
      ...kos(1, 'Arduino Uno R3', 'A-001'),
      kategorija: { naziv: 'Mikrokrmilniki' },
      status: 'NA_VOLJO',
      trenutnoStanje: 'BREZHIBNO',
    },
    {
      ...kos(2, 'Raspberry Pi 5', 'R-002'),
      kategorija: { naziv: 'Mikrokrmilniki' },
      status: 'V_OKVARI',
      trenutnoStanje: 'POSKODOVANO',
    },
    {
      ...kos(3, 'Kamera Sony', 'K-003'),
      kategorija: { naziv: 'Kamere' },
      status: 'NA_VOLJO',
      trenutnoStanje: 'BREZHIBNO',
    },
  ];

  it('iskanje ne razlikuje velikih in malih črk; filter po kategoriji', async () => {
    const { odjemalec } = await povezi({ 'GET /api/oprema': () => [200, KATALOG] });

    const poNazivu = vsebina(
      await odjemalec.callTool({ name: 'poisci_opremo', arguments: { iskanje: 'ardu' } }),
    );
    expect(poNazivu.kosi.map((k) => k.id)).toEqual([1]);

    const poKategoriji = vsebina(
      await odjemalec.callTool({ name: 'poisci_opremo', arguments: { kategorija: 'mikro' } }),
    );
    expect(poKategoriji.kosi.map((k) => k.id)).toEqual([1, 2]);
    expect(poKategoriji.kosi[1]).toMatchObject({
      kategorija: 'Mikrokrmilniki',
      status: 'V_OKVARI',
    });
  });

  it('vkljuciUmaknjene pošlje ?vsi=true', async () => {
    let vsi;
    const { odjemalec } = await povezi({
      'GET /api/oprema': ({ iskalni }) => ((vsi = iskalni.get('vsi')), [200, []]),
    });
    await odjemalec.callTool({ name: 'poisci_opremo', arguments: { vkljuciUmaknjene: true } });
    expect(vsi).toBe('true');
  });

  it('zasedenost: obdobja in prost', async () => {
    const { odjemalec } = await povezi({
      'GET /api/oprema/1/zasedenost': ({ iskalni }) => {
        expect(Object.fromEntries(iskalni)).toEqual({ od: '2026-11-01', do: '2026-11-30' });
        return [200, [{ od: '2026-11-20', do: '2026-11-22' }]];
      },
    });
    const rezultat = await odjemalec.callTool({
      name: 'zasedenost_kosa',
      arguments: { kosId: 1, od: '2026-11-01', do: '2026-11-30' },
    });
    expect(vsebina(rezultat)).toEqual({
      kosId: 1,
      od: '2026-11-01',
      do: '2026-11-30',
      prost: false,
      zasedeno: [{ od: '2026-11-20', do: '2026-11-22' }],
    });
  });

  it('napačen datum ali do pred od: napaka brez klica backenda', async () => {
    const { odjemalec, fetch } = await povezi();
    const napacna = [
      { kosId: 1, od: '20.11.2026', do: '2026-11-30' },
      { kosId: 1, od: '2026-11-30', do: '2026-11-01' },
    ];
    for (const argumenti of napacna) {
      const rezultat = await odjemalec.callTool({ name: 'zasedenost_kosa', arguments: argumenti });
      expect(rezultat.isError).toBe(true);
    }
    expect(klici(fetch)).toEqual([]);
  });
});

describe('odobri_rezervacijo in zavrni_rezervacijo', () => {
  it('odobritev pošlje PATCH na odobritev', async () => {
    const { odjemalec, fetch } = await povezi({
      'PATCH /api/rezervacije/5/odobritev': () => [200, rezervacija(5, { status: 'ODOBRENA' })],
    });

    const rezultat = await odjemalec.callTool({ name: 'odobri_rezervacijo', arguments: { id: 5 } });

    expect(klici(fetch)).toEqual(['PATCH /api/rezervacije/5/odobritev']);
    expect(vsebina(rezultat)).toMatchObject({
      sporocilo: 'Rezervacija 5 je odobrena.',
      rezervacija: { id: 5, status: 'ODOBRENA' },
    });
  });

  it('odobritev neoddane rezervacije: 409 iz backenda kot napaka orodja', async () => {
    const { odjemalec } = await povezi({
      'PATCH /api/rezervacije/5/odobritev': () => [
        409,
        { sporocilo: 'Rezervacije s statusom »Odobrena« ni mogoče spremeniti v »Odobrena«.' },
      ],
    });
    const rezultat = await odjemalec.callTool({ name: 'odobri_rezervacijo', arguments: { id: 5 } });
    expect(rezultat.isError).toBe(true);
    expect(vsebina(rezultat)).toMatch(/HTTP 409.*ni mogoče spremeniti/);
  });

  it('zavrnitev preslika razlog in komentar v polja backenda', async () => {
    let poslano;
    const { odjemalec } = await povezi({
      'PATCH /api/rezervacije/5/zavrnitev': ({ telo }) => {
        poslano = telo;
        return [
          200,
          rezervacija(5, { status: 'ZAVRNJENA', razlogZavrnitve: telo.razlogZavrnitve }),
        ];
      },
    });

    const rezultat = await odjemalec.callTool({
      name: 'zavrni_rezervacijo',
      arguments: {
        id: 5,
        razlog: 'ZAMUJENA_IZPOSOJA',
        komentar: '  Najprej vrnite kamero K-007.  ',
      },
    });

    expect(poslano).toEqual({
      razlogZavrnitve: 'ZAMUJENA_IZPOSOJA',
      komentarTehnika: 'Najprej vrnite kamero K-007.',
    });
    expect(vsebina(rezultat).rezervacija).toMatchObject({ status: 'ZAVRNJENA' });
  });

  it('zavrnitev brez komentarja pošlje komentarTehnika null', async () => {
    let poslano;
    const { odjemalec } = await povezi({
      'PATCH /api/rezervacije/5/zavrnitev': ({ telo }) => ((poslano = telo), [200, rezervacija(5)]),
    });
    await odjemalec.callTool({
      name: 'zavrni_rezervacijo',
      arguments: { id: 5, razlog: 'NEUSTREZEN_NAMEN' },
    });
    expect(poslano.komentarTehnika).toBeNull();
  });

  it('zavrnitev brez razloga ali z neznanim razlogom: napaka brez klica backenda', async () => {
    const { odjemalec, fetch } = await povezi();
    for (const argumenti of [
      { id: 5 },
      { id: 5, razlog: 'KER_TAKO' },
      { id: 5, razlog: 'NEUSTREZEN_NAMEN', komentar: 'x'.repeat(501) },
    ]) {
      const rezultat = await odjemalec.callTool({
        name: 'zavrni_rezervacijo',
        arguments: argumenti,
      });
      expect(rezultat.isError).toBe(true);
    }
    expect(klici(fetch)).toEqual([]);
  });

  it('napake po poljih iz 400 so v sporočilu', async () => {
    const { odjemalec } = await povezi({
      'PATCH /api/rezervacije/5/zavrnitev': () =>
        json(400, {
          sporocilo: 'Neveljavni podatki.',
          napake: [{ polje: 'razlogZavrnitve', sporocilo: 'Izberite razlog zavrnitve.' }],
        }),
    });
    const rezultat = await odjemalec.callTool({
      name: 'zavrni_rezervacijo',
      arguments: { id: 5, razlog: 'NEUSTREZEN_NAMEN' },
    });
    expect(vsebina(rezultat)).toBe(
      'Napaka backenda (HTTP 400): Neveljavni podatki.\n- razlogZavrnitve: Izberite razlog zavrnitve.',
    );
  });
});
