import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const output = resolve(root, '.vercel/output');
const config = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
await readFile(resolve(root, 'dist/index.html'));
await readFile(resolve(root, 'dist/trace.wasm'));
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(resolve(root, 'dist'), resolve(output, 'static'), { recursive: true });
await writeFile(
  resolve(output, 'config.json'),
  `${JSON.stringify(
    {
      version: 3,
      routes: [
        ...config.headers.map(
          (rule: { source: string; headers: { key: string; value: string }[] }) => ({
            src: rule.source,
            headers: Object.fromEntries(rule.headers.map((header) => [header.key, header.value])),
            continue: true,
          }),
        ),
        { handle: 'filesystem' },
        { src: '/lab(?:/[^/]+)?/?', dest: '/index.html' },
        ...['/inside', '/local', '/footer'].map((src) => ({ src, dest: '/index.html' })),
      ],
    },
    null,
    2,
  )}\n`,
);
console.log('Static deployment prepared in .vercel/output. No runner or credentials included.');
