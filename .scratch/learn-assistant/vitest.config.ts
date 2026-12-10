import { defineConfig } from 'vitest/config';

// code/ holds samples meant to be copied into the repo; they do not run here.
export default defineConfig({ test: { include: ['template/**/*.test.ts', 'practice/**/*.test.ts'] } });
