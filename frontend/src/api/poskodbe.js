// Zapisi o poškodbah (US-15, docs/specs/002-razresitev-poskodbe).
import { klic } from './klic.js';

// Vsi zapisi, najnovejši najprej: [{ id, opis, razresen, ustvarjeno, razresenoOb, rezervacijaId,
// kos: { id, naziv, inventarnaStevilka }, uporabnik: { id, ime, priimek, email } }].
export const seznamPoskodb = ({ signal } = {}) => klic('/api/poskodbe', { signal });

// Razrešitev; vrne zapis z razresen: true in razresenoOb.
export const razresiPoskodbo = (id) => klic(`/api/poskodbe/${id}/razresitev`, { metoda: 'PATCH' });
