#!/usr/bin/env node

console.error(
  'The JSON token manager is deprecated. Use the authenticated /api/v1/licenses endpoints documented in docs/UPDATE_SERVER.md.'
);
process.exitCode = 1;
