// Poškodbe (US-15, dokument 07, 5.8, docs/specs/002-razresitev-poskodbe): zavihka Nerazrešene
// in Razrešene. Tehnik nerazrešeno poškodbo po potrditvi označi kot razrešeno; zapis ostane
// viden med razrešenimi z datumom razrešitve, opozorilo pri uporabnikovih rezervacijah izgine.
import { useState } from 'react';
import { razresiPoskodbo, seznamPoskodb } from '../api/poskodbe.js';
import GlavaStrani from '../components/GlavaStrani.jsx';
import Gumb from '../components/Gumb.jsx';
import NapakaNalaganja from '../components/NapakaNalaganja.jsx';
import { PotrditvenoOkno } from '../components/PogovornoOkno.jsx';
import PraznoStanje from '../components/PraznoStanje.jsx';
import { SkeletTabele } from '../components/Skelet.jsx';
import Tabela from '../components/Tabela.jsx';
import Vsebina from '../components/Vsebina.jsx';
import Zavihki from '../components/Zavihki.jsx';
import { usePodatki } from '../hooks/usePodatki.js';
import { useObvestila } from '../obvestila/useObvestila.js';
import { datumVLjubljani, datumZLetom } from '../utils/datumi.js';

// ustvarjeno in razresenoOb sta trenutka (ISO); prikažemo dan v Ljubljani.
const dan = (trenutek) => datumZLetom(datumVLjubljani(new Date(trenutek)));
const oznakaKosa = (kos) => `${kos.naziv} (${kos.inventarnaStevilka})`;

const stolpecUporabnika = {
  kljuc: 'uporabnik',
  oznaka: 'Uporabnik',
  vrednost: (p) => (
    <>
      <span className="block font-medium text-gray-900">
        {p.uporabnik.ime} {p.uporabnik.priimek}
      </span>
      <a href={`mailto:${p.uporabnik.email}`} className="text-sm text-brand-600 hover:underline">
        {p.uporabnik.email}
      </a>
    </>
  ),
  razvrsti: (p) => `${p.uporabnik.priimek} ${p.uporabnik.ime}`,
};

const stolpecKosa = {
  kljuc: 'kos',
  oznaka: 'Oprema',
  vrednost: (p) => (
    <>
      {p.kos.naziv}{' '}
      <span className="text-sm text-gray-600 tabular-nums">({p.kos.inventarnaStevilka})</span>
    </>
  ),
  razvrsti: (p) => p.kos.naziv,
};

const stolpecZapisa = {
  kljuc: 'ustvarjeno',
  oznaka: 'Zapisano',
  vrednost: (p) => dan(p.ustvarjeno),
  razvrsti: (p) => p.ustvarjeno,
  stevilka: true,
};

const stolpecOpisa = { kljuc: 'opis', oznaka: 'Opis poškodbe', vrednost: (p) => p.opis };

const stolpciNerazresenih = (onRazresi) => [
  stolpecUporabnika,
  stolpecKosa,
  stolpecZapisa,
  stolpecOpisa,
  {
    kljuc: 'dejanje',
    oznaka: 'Dejanje',
    vrednost: (p) => (
      <Gumb
        razlicica="sekundarni"
        velikost="majhna"
        onClick={() => onRazresi(p)}
        aria-label={`Označi kot razrešeno: ${oznakaKosa(p.kos)}`}
      >
        Označi kot razrešeno
      </Gumb>
    ),
  },
];

const STOLPCI_RAZRESENIH = [
  stolpecUporabnika,
  stolpecKosa,
  stolpecZapisa,
  stolpecOpisa,
  {
    kljuc: 'razresenoOb',
    oznaka: 'Razrešeno',
    vrednost: (p) => dan(p.razresenoOb),
    razvrsti: (p) => p.razresenoOb,
    stevilka: true,
  },
];

function Seznam({ zapisi, naslov, stolpci, prazno }) {
  if (zapisi.length === 0) return <PraznoStanje ikona="kljukica" naslov={prazno} />;
  return (
    <Tabela
      naslov={naslov}
      stolpci={stolpci}
      vrstice={zapisi}
      zacetnoRazvrscanje={{ kljuc: 'ustvarjeno', smer: 'padajoce' }}
    />
  );
}

export default function TehnikPoskodbe() {
  const { podatki, nalaganje, napaka, osvezi, setPodatki } = usePodatki(seznamPoskodb);
  const obvesti = useObvestila();
  const [zaRazresitev, setZaRazresitev] = useState(null);
  const [razresevanje, setRazresevanje] = useState(false);
  const [napakaRazresitve, setNapakaRazresitve] = useState(null);

  const odpriRazresitev = (p) => {
    setNapakaRazresitve(null);
    setZaRazresitev(p);
  };

  const zapriRazresitev = () => {
    if (!razresevanje) setZaRazresitev(null);
  };

  async function potrdiRazresitev() {
    setRazresevanje(true);
    setNapakaRazresitve(null);
    try {
      const razresen = await razresiPoskodbo(zaRazresitev.id);
      // Lokalna posodobitev: zavihka se preračunata iz podatkov.
      setPodatki((seznam) => seznam.map((p) => (p.id === razresen.id ? razresen : p)));
      setZaRazresitev(null);
      obvesti('Poškodba je označena kot razrešena');
    } catch (e) {
      setNapakaRazresitve(e.message);
      // 409: drug tehnik je poškodbo medtem že razrešil – pokaži aktualno stanje.
      if (e.status === 409) osvezi();
    } finally {
      setRazresevanje(false);
    }
  }

  let vsebina;
  if (nalaganje) vsebina = <SkeletTabele stolpci={5} />;
  else if (napaka) vsebina = <NapakaNalaganja napaka={napaka} onPonovi={osvezi} />;
  else {
    const nerazresene = podatki.filter((p) => !p.razresen);
    const razresene = podatki.filter((p) => p.razresen);
    vsebina = (
      <Zavihki
        oznaka="Poškodbe"
        zavihki={[
          {
            kljuc: 'nerazresene',
            oznaka: `Nerazrešene (${nerazresene.length})`,
            vsebina: (
              <Seznam
                zapisi={nerazresene}
                naslov="Nerazrešene poškodbe"
                stolpci={stolpciNerazresenih(odpriRazresitev)}
                prazno="Ni nerazrešenih poškodb"
              />
            ),
          },
          {
            kljuc: 'razresene',
            oznaka: `Razrešene (${razresene.length})`,
            vsebina: (
              <Seznam
                zapisi={razresene}
                naslov="Razrešene poškodbe"
                stolpci={STOLPCI_RAZRESENIH}
                prazno="Ni razrešenih poškodb"
              />
            ),
          },
        ]}
      />
    );
  }

  return (
    <Vsebina>
      <GlavaStrani
        naslov="Poškodbe"
        opis="Zapisi o poškodbah ob vračilu. Ko je oprema popravljena ali nadomeščena, poškodbo označite kot razrešeno."
      />
      <div className="mt-6">{vsebina}</div>
      <PotrditvenoOkno
        odprto={zaRazresitev !== null}
        onZapri={zapriRazresitev}
        onPotrdi={potrdiRazresitev}
        naslov="Razrešitev poškodbe"
        potrdi="Označi kot razrešeno"
        nalaganje={razresevanje}
        napaka={napakaRazresitve}
      >
        {zaRazresitev && (
          <>
            <p>Ali je poškodba poravnana?</p>
            <p className="mt-2 text-sm text-gray-600">
              {oznakaKosa(zaRazresitev.kos)} · {zaRazresitev.uporabnik.ime}{' '}
              {zaRazresitev.uporabnik.priimek}
            </p>
            <p className="mt-1 text-sm text-gray-900">{zaRazresitev.opis}</p>
          </>
        )}
      </PotrditvenoOkno>
    </Vsebina>
  );
}
