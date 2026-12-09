// Nastavitve iz okoljskih spremenljivk. Poverilnice agenta niso nikoli v repozitoriju:
// nastavi jih uporabnik v okolju, iz katerega zažene agenta (glej mcp-server/README.md).
import { z } from 'zod';

const shema = z.object({
  RENTAJ_API_URL: z
    .url('RENTAJ_API_URL mora biti naslov, npr. http://localhost:3000.')
    .default('http://localhost:3000')
    // Brez končne poševnice, da je `${url}/api/...` vedno pravilen.
    .transform((url) => url.replace(/\/+$/, '')),
  RENTAJ_AGENT_EMAIL: z.email('RENTAJ_AGENT_EMAIL mora biti e-poštni naslov računa agenta.'),
  RENTAJ_AGENT_GESLO: z.string().min(1, 'RENTAJ_AGENT_GESLO ni nastavljen.'),
});

// Vrne { url, email, geslo } ali vrže napako s seznamom manjkajočih/napačnih spremenljivk.
export function preberiNastavitve(env = process.env) {
  const rezultat = shema.safeParse({
    RENTAJ_API_URL: env.RENTAJ_API_URL || undefined,
    RENTAJ_AGENT_EMAIL: env.RENTAJ_AGENT_EMAIL ?? '',
    RENTAJ_AGENT_GESLO: env.RENTAJ_AGENT_GESLO ?? '',
  });
  if (!rezultat.success) {
    const napake = rezultat.error.issues.map((i) => `- ${i.message}`).join('\n');
    throw new Error(`Napačne nastavitve MCP strežnika Rentaj.me:\n${napake}`);
  }
  const { RENTAJ_API_URL, RENTAJ_AGENT_EMAIL, RENTAJ_AGENT_GESLO } = rezultat.data;
  return { url: RENTAJ_API_URL, email: RENTAJ_AGENT_EMAIL, geslo: RENTAJ_AGENT_GESLO };
}
