import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    // Component/DOM tests run in jsdom by default. Node-only tests opt out with
    // a `// @vitest-environment node` docblock at the top of the file.
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    // Globals let @testing-library/react register its automatic afterEach
    // cleanup; tests still import describe/it/expect explicitly.
    globals: true,
    css: false,
    clearMocks: true,
    restoreMocks: true,
    unstubGlobals: true,
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
