import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
let toolchain: string | undefined;
async function run(command: string[], env = process.env) {
  const child = Bun.spawn(command, { cwd: root, env, stdout: 'inherit', stderr: 'inherit' });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${command[0]} failed with exit code ${code}`);
}

try {
  const env = { ...process.env, GOTOOLCHAIN: 'local' };
  if (!Bun.which('go')) {
    const module = await readFile(join(root, 'go.mod'), 'utf8');
    const version = module
      .split('\n')
      .find((line) => line.startsWith('go '))
      ?.slice(3)
      .trim();
    if (!version) throw new Error('go.mod must declare a Go version');
    const arch = process.arch === 'x64' ? 'amd64' : process.arch === 'arm64' ? 'arm64' : undefined;
    if (!arch || !['linux', 'darwin'].includes(process.platform))
      throw new Error('Unsupported Go build platform');
    const response = await fetch('https://go.dev/dl/?mode=json&include=all');
    if (!response.ok) throw new Error(`Go release metadata failed: ${response.status}`);
    const releases = (await response.json()) as {
      version: string;
      files: { filename: string; os: string; arch: string; kind: string; sha256: string }[];
    }[];
    const file = releases
      .find((release) => release.version === `go${version}`)
      ?.files.find(
        (file) => file.os === process.platform && file.arch === arch && file.kind === 'archive',
      );
    if (!file)
      throw new Error(`Official Go ${version} archive unavailable for ${process.platform}/${arch}`);
    console.log(`Installing verified Go ${version} for the WASM build`);
    const archive = await fetch(`https://go.dev/dl/${file.filename}`);
    if (!archive.ok) throw new Error(`Go download failed: ${archive.status}`);
    const bytes = Buffer.from(await archive.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== file.sha256)
      throw new Error('Go archive checksum mismatch');
    toolchain = await mkdtemp(join(tmpdir(), 'gofunc-go-'));
    const path = join(toolchain, 'go.tar.gz');
    await writeFile(path, bytes);
    await run(['tar', '-xzf', path, '-C', toolchain]);
    env.PATH = `${join(toolchain, 'go/bin')}${delimiter}${env.PATH ?? ''}`;
    env.GOROOT = join(toolchain, 'go');
  }
  await run(['make', 'LOW_MEMORY=1', 'web'], env);
} finally {
  if (toolchain) await rm(toolchain, { recursive: true, force: true });
}
