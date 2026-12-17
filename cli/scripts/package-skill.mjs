import { cpSync } from 'node:fs';

cpSync(new URL('../../skills/marcel/', import.meta.url), new URL('../dist/skills/marcel/', import.meta.url), { recursive: true });
