import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Le date dei test sono scritte nell'ora italiana.
process.env.TZ = 'Europe/Rome';

export default defineConfig({
  resolve: {
    alias: {
      // La logica dei moduli usa solo le parti del core senza interfaccia: nei test evitiamo React Native.
      '@vibeplanner/core': fileURLToPath(new URL('./tests/core-pure.ts', import.meta.url)),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
