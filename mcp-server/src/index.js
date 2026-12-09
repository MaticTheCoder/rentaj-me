#!/usr/bin/env node
// Zagon MCP strežnika Rentaj.me prek stdio (agent ga zažene sam, glej .mcp.json).
// stdout je rezerviran za protokol MCP – vsa sporočila gredo na stderr.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ustvariBackend } from './backend.js';
import { preberiNastavitve } from './nastavitve.js';
import { ustvariStreznik } from './streznik.js';

try {
  const nastavitve = preberiNastavitve();
  const streznik = ustvariStreznik(ustvariBackend(nastavitve));
  await streznik.connect(new StdioServerTransport());
  console.error(`MCP strežnik Rentaj.me teče (backend ${nastavitve.url}).`);
} catch (napaka) {
  console.error(napaka.message);
  process.exit(1);
}
