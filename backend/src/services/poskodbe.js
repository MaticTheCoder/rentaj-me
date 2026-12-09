// US-15: seznam zapisov o poškodbah in razrešitev (specifikacija 002).
// Razrešen zapis ostane v bazi (trajna evidenca, dokument 03), opozorila (US-11) pa štejejo le
// zapise z razresen = false, zato po razrešitvi opozorilo samodejno izgine.
import { prisma } from '../db.js';
import { ApiError } from '../utils/ApiError.js';

const izbira = {
  id: true,
  opis: true,
  razresen: true,
  ustvarjeno: true,
  razresenoOb: true,
  postavka: {
    select: {
      rezervacijaId: true,
      kosOpreme: { select: { id: true, naziv: true, inventarnaStevilka: true } },
      rezervacija: {
        select: { uporabnik: { select: { id: true, ime: true, priimek: true, email: true } } },
      },
    },
  },
};

const predstaviPoskodbo = ({ postavka, ...zapis }) => ({
  ...zapis,
  rezervacijaId: postavka.rezervacijaId,
  kos: postavka.kosOpreme,
  uporabnik: postavka.rezervacija.uporabnik,
});

// razresen: true, false ali undefined (vsi zapisi). Najnovejši zapisi najprej.
export async function seznamPoskodb({ razresen } = {}) {
  const zapisi = await prisma.zapisPoskodbe.findMany({
    where: razresen === undefined ? {} : { razresen },
    orderBy: [{ ustvarjeno: 'desc' }, { id: 'desc' }],
    select: izbira,
  });
  return zapisi.map(predstaviPoskodbo);
}

export async function razresiPoskodbo(id, zdaj = new Date()) {
  // Pogojna posodobitev je atomična: od dveh hkratnih razrešitev uspe le ena, druga dobi 409.
  const { count } = await prisma.zapisPoskodbe.updateMany({
    where: { id, razresen: false },
    data: { razresen: true, razresenoOb: zdaj },
  });
  if (count === 0) {
    const obstaja = await prisma.zapisPoskodbe.findUnique({ where: { id }, select: { id: true } });
    throw obstaja
      ? new ApiError(409, 'Poškodba je že razrešena.')
      : new ApiError(404, 'Zapis o poškodbi ne obstaja.');
  }
  return predstaviPoskodbo(
    await prisma.zapisPoskodbe.findUnique({ where: { id }, select: izbira }),
  );
}
