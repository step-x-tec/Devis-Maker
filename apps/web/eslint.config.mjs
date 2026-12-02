import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

export default [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // L'apostrophe droite est normale en français : la règle générerait du bruit sans protéger de rien.
  { rules: { 'react/no-unescaped-entities': 'off' } },
  { ignores: ['.next/**', 'node_modules/**'] },
];
