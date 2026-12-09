// Preizkus MCP strežnika proti pravemu backendu: zažene src/index.js prek stdio (tako kot agent),
// izpiše orodja in vire ter pokliče le orodja za BRANJE – podatkov ne spreminja.
// Zagon: npm run preizkus (potrebuje RENTAJ_API_URL, RENTAJ_AGENT_EMAIL, RENTAJ_AGENT_GESLO).
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL('../src/index.js', import.meta.url).pathname],
  env: { ...process.env },
  stderr: 'inherit',
});
const odjemalec = new Client({ name: 'rentaj-preizkus', version: '1.0.0' });

const izpisi = (naslov, rezultat) => {
  console.log(`\n== ${naslov}${rezultat.isError ? ' (NAPAKA)' : ''}`);
  console.log(rezultat.content[0].text.slice(0, 1500));
};

try {
  await odjemalec.connect(transport);
  const { tools } = await odjemalec.listTools();
  const { resources } = await odjemalec.listResources();
  console.log(`Orodja: ${tools.map((t) => t.name).join(', ')}`);
  console.log(`Viri: ${resources.map((r) => r.uri).join(', ')}`);

  const kategorije = await odjemalec.readResource({ uri: 'rentaj://kategorije' });
  console.log(`\n== rentaj://kategorije\n${kategorije.contents[0].text.slice(0, 500)}`);

  const oddane = await odjemalec.callTool({
    name: 'seznam_rezervacij',
    arguments: { status: 'ODDANA' },
  });
  izpisi('seznam_rezervacij { status: ODDANA }', oddane);

  const prva = JSON.parse(oddane.content[0].text).rezervacije?.[0];
  if (prva) {
    izpisi(
      `podrobnosti_rezervacije { id: ${prva.id} }`,
      await odjemalec.callTool({ name: 'podrobnosti_rezervacije', arguments: { id: prva.id } }),
    );
  }
  izpisi(
    'poisci_opremo { iskanje: "a" }',
    await odjemalec.callTool({ name: 'poisci_opremo', arguments: { iskanje: 'a' } }),
  );
} finally {
  await odjemalec.close();
}
