import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { izrisi } from './pomocniki.jsx';

const zapis = (id, ime, opis, ostalo = {}) => ({
  id,
  opis,
  razresen: false,
  ustvarjeno: '2026-11-03T09:00:00.000Z',
  razresenoOb: null,
  rezervacijaId: id + 100,
  kos: { id, naziv: 'Arduino Uno', inventarnaStevilka: `A-0${id}` },
  uporabnik: { id: id + 10, ime, priimek: 'Kos', email: `${ime.toLowerCase()}@um.si` },
  ...ostalo,
});

const ZAPISI = [
  zapis(1, 'Ana', 'Zlomljen priključek'),
  zapis(2, 'Bor', 'Počen zaslon', {
    razresen: true,
    ustvarjeno: '2026-10-10T09:00:00.000Z',
    razresenoOb: '2026-10-20T09:00:00.000Z',
  }),
];

const razresitevUspela = ({ parametri }) => {
  const id = Number(parametri.id);
  return [
    200,
    {
      ...ZAPISI.find((z) => z.id === id),
      razresen: true,
      razresenoOb: '2026-11-12T09:00:00.000Z',
    },
  ];
};

const odpri = (obdelava = razresitevUspela, seznam = ZAPISI) =>
  izrisi('/tehnik/poskodbe', {
    vloga: 'TEHNIK',
    api: {
      'GET /api/poskodbe': () => [200, seznam],
      'PATCH /api/poskodbe/:id/razresitev': obdelava,
    },
  });

const klicaneRazresitve = (fetch) =>
  fetch.mock.calls.filter(
    ([url, { method } = {}]) => method === 'PATCH' && url.includes('razresitev'),
  );

// Tabela izriše tudi kartice za ozke zaslone (skrite s CSS), zato gumb iščemo v tabeli.
const gumbRazresitve = async () =>
  within(await screen.findByRole('table', { name: 'Nerazrešene poškodbe' })).getByRole('button', {
    name: 'Označi kot razrešeno: Arduino Uno (A-01)',
  });

const vrsticeTabele = (naslov) =>
  within(screen.getByRole('table', { name: naslov }))
    .getAllByRole('row')
    .slice(1);

describe('stran Poškodbe (US-15)', () => {
  it('Nerazrešene: uporabnik, kos z inventarno številko, datum in opis', async () => {
    const { fetch } = odpri();
    expect(await screen.findByRole('tab', { name: 'Nerazrešene (1)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Razrešene (1)' })).toBeTruthy();

    const [vrstica] = vrsticeTabele('Nerazrešene poškodbe');
    expect(within(vrstica).getByText('Ana Kos')).toBeTruthy();
    expect(within(vrstica).getByText('ana@um.si')).toBeTruthy();
    expect(within(vrstica).getByText('Arduino Uno')).toBeTruthy();
    expect(within(vrstica).getByText('(A-01)')).toBeTruthy();
    expect(within(vrstica).getByText('3. 11. 2026')).toBeTruthy();
    expect(within(vrstica).getByText('Zlomljen priključek')).toBeTruthy();
    expect(fetch.mock.calls.some(([url]) => url === '/api/poskodbe')).toBe(true);
  });

  it('Razrešene: zapis z datumom razrešitve, brez gumba', async () => {
    const uporabnik = userEvent.setup();
    odpri();
    await uporabnik.click(await screen.findByRole('tab', { name: 'Razrešene (1)' }));

    const [vrstica] = vrsticeTabele('Razrešene poškodbe');
    expect(within(vrstica).getByText('Počen zaslon')).toBeTruthy();
    expect(within(vrstica).getByText('20. 10. 2026')).toBeTruthy();
    expect(within(vrstica).queryByRole('button')).toBeNull();
  });

  it('pred razrešitvijo vpraša za potrditev; Nazaj ne razreši', async () => {
    const uporabnik = userEvent.setup();
    const { fetch } = odpri();

    await uporabnik.click(await gumbRazresitve());
    const okno = screen.getByRole('dialog');
    expect(within(okno).getByText('Ali je poškodba poravnana?')).toBeTruthy();
    expect(within(okno).getByText(/Zlomljen priključek/)).toBeTruthy();
    expect(within(okno).getByText(/A-01/)).toBeTruthy();
    expect(klicaneRazresitve(fetch)).toHaveLength(0);

    await uporabnik.click(within(okno).getByRole('button', { name: 'Nazaj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(klicaneRazresitve(fetch)).toHaveLength(0);
  });

  it('po potrditvi razreši in zapis premakne med Razrešene', async () => {
    const uporabnik = userEvent.setup();
    const { fetch } = odpri();

    await uporabnik.click(await gumbRazresitve());
    await uporabnik.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Označi kot razrešeno' }),
    );

    expect(await screen.findByText('Poškodba je označena kot razrešena')).toBeTruthy();
    expect(klicaneRazresitve(fetch).map(([url]) => url)).toEqual(['/api/poskodbe/1/razresitev']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Nerazrešene (0)' })).toBeTruthy();
    expect(screen.getByText('Ni nerazrešenih poškodb')).toBeTruthy();

    await uporabnik.click(screen.getByRole('tab', { name: 'Razrešene (2)' }));
    const razresena = vrsticeTabele('Razrešene poškodbe').find((v) =>
      v.textContent.includes('Zlomljen priključek'),
    );
    expect(within(razresena).getByText('12. 11. 2026')).toBeTruthy();
  });

  it('napaka API-ja se prikaže v oknu, okno ostane odprto', async () => {
    const uporabnik = userEvent.setup();
    odpri(() => [409, { sporocilo: 'Poškodba je že razrešena.' }]);

    await uporabnik.click(await gumbRazresitve());
    const okno = screen.getByRole('dialog');
    await uporabnik.click(within(okno).getByRole('button', { name: 'Označi kot razrešeno' }));

    expect((await within(okno).findByRole('alert')).textContent).toBe('Poškodba je že razrešena.');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('brez poškodb: prazno stanje', async () => {
    odpri(razresitevUspela, []);
    expect(await screen.findByText('Ni nerazrešenih poškodb')).toBeTruthy();
  });

  it('izposojevalec nima dostopa', async () => {
    const { router } = izrisi('/tehnik/poskodbe', { vloga: 'STUDENT', api: {} });
    await screen.findByRole('heading', { level: 1 });
    expect(router.state.location.pathname).toBe('/katalog');
  });
});
