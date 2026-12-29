import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const noRendering = {
  group: ['react', 'react-dom', 'three', 'three/*', '@react-three/*'],
  message: 'La simulación y los datos no pueden depender del renderizado ni de React.',
};
const noUpperLayers = {
  group: ['@/app/*', '@/game/*', '@/ui/*', '@/state/*'],
  message: 'Las capas inferiores no pueden importar de las superiores.',
};

export default defineConfig([
  globalIgnores(['dist', 'release']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      prettier,
    ],
  },
  // Fronteras de la arquitectura (ver docs/ARCHITECTURE.md): se comprueban en cada lint.
  {
    files: ['src/engine/rendering/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noUpperLayers] }] },
  },
  {
    files: [
      'src/core/**',
      'src/entities/**',
      'src/materials/**',
      'src/editor/**',
      'src/systems/**',
      'src/persistence/**',
      'src/lessons/**',
      'src/experiments/**',
      'src/engine/physics/**',
      'src/engine/simulation/**',
    ],
    rules: { 'no-restricted-imports': ['error', { patterns: [noRendering, noUpperLayers] }] },
  },
  {
    files: ['src/game/runtime/**', 'src/game/player/**', 'src/game/level/**'],
    ignores: ['**/*.tsx'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noRendering] }] },
  },
]);
