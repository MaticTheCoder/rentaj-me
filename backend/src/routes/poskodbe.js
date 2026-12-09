// Zapisi o poškodbah (US-15). Logika je v services/poskodbe.js, tu sta le validacija in dostop.
// Razreševanje je po kriteriju 5 dovoljeno le tehniku, zato tudi administrator dobi 403.
import { Router } from 'express';
import { z } from 'zod';
import { zahtevajPrijavo, zahtevajVlogo } from '../middleware/avtentikacija.js';
import { validiraj } from '../middleware/validiraj.js';
import { razresiPoskodbo, seznamPoskodb } from '../services/poskodbe.js';
import { idShema } from '../utils/sheme.js';

export const poskodbeRouter = Router();

poskodbeRouter.use(zahtevajPrijavo);

// ?razresen=true|false; brez parametra vsi zapisi.
const filterShema = z.object({
  razresen: z
    .enum(['true', 'false'], 'Parameter razresen je lahko true ali false.')
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

// GET /api/poskodbe?razresen= – zapisi o poškodbah, najnovejši najprej (US-15), tehnik.
poskodbeRouter.get(
  '/',
  zahtevajVlogo('TEHNIK'),
  validiraj(filterShema, 'query'),
  async (req, res) => {
    res.json(await seznamPoskodb(req.query));
  },
);

// PATCH /api/poskodbe/:id/razresitev – tehnik označi poškodbo kot razrešeno (US-15).
poskodbeRouter.patch(
  '/:id/razresitev',
  zahtevajVlogo('TEHNIK'),
  validiraj(idShema, 'params'),
  async (req, res) => {
    res.json(await razresiPoskodbo(req.params.id));
  },
);
