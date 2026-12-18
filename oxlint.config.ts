import { defineConfig } from 'oxlint';
import agenticLint from '@reliquary/agentic-lint';

export default defineConfig({
  extends:        [agenticLint],
  ignorePatterns: ['handoff/**'],
});
