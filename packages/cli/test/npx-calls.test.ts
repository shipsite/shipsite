import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateAiConfig } from '../src/workspace/generators/ai-config';
import { generateProjectFiles } from '../../create-shipsite/src/scaffold';

// An unrelated npm package is also called `shipsite`. Where ours is not installed, these programs
// can download and run that one. Only `npx --no --` does not, and without the `--` npx reads
// `shipsite` as the value of `--no`.
const downloader = /\b(?:npx|pnpx|bunx|npm[ \t]+(?:exec|x)|(?:pnpm|yarn)[ \t]+dlx)(?:[ \t]+-\S+)*[ \t]+shipsite(?![\w-]|\.\w)/g;

function unsafeCalls(text: string): string[] {
  return (text.match(downloader) ?? []).filter((call) => call !== 'npx --no -- shipsite');
}

const sources = [
  'README.md',
  'CONTRIBUTING.md',
  'skills/shipsite/SKILL.md',
  'packages/cli/src/workspace/generators/ai-config.ts',
  'packages/cli/src/index.ts',
  ...readdirSync(new URL('../src/commands/', import.meta.url))
    .filter((file) => file.endsWith('.ts'))
    .map((file) => `packages/cli/src/commands/${file}`),
  'packages/components/components.json',
  'packages/create-shipsite/src/index.ts',
  'packages/create-shipsite/src/scaffold.ts',
];

const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf-8');

const cases = (file: string) => [...read(file).matchAll(/case '([^']+)':/g)].map((match) => match[1]);

// The commands the CLI really has: the cases of the switch in its entry point, and the kinds of `add`
const commands = cases('packages/cli/src/index.ts');
const kinds = cases('packages/cli/src/commands/add.ts');
const known = [...commands, ...kinds.map((kind) => `add ${kind}`)];

function unknownCommands(text: string): string[] {
  const used = text.matchAll(/(?<![\w@./-])shipsite[ \t]+(add[ \t]+[a-z][\w-]*|[a-z][\w-]*)/g);
  return [...used].map((match) => match[1].replace(/[ \t]+/, ' ')).filter((command) => !known.includes(command));
}

// The scripts that new projects of both templates have
const [customScripts, defaultScripts] = (['custom', 'shipsite'] as const).map((template) => {
  const files = generateProjectFiles({ projectName: 'example', template });
  const manifest = files.find((file) => file.path === 'package.json');
  return Object.keys(JSON.parse(manifest?.content ?? '{}').scripts ?? {});
});
const scripts = customScripts.filter((script) => defaultScripts.includes(script));

function unknownScripts(text: string): string[] {
  const used = text.matchAll(/\bp?npm run ([\w:-]+)/g);
  return [...used].map((match) => match[1]).filter((script) => !scripts.includes(script));
}

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('calls of the CLI', () => {
  it.each([
    'npx shipsite build',
    'npx -y shipsite build',
    'npx --no shipsite build',
    'npx --no-install=false shipsite build',
    'npx shipsite@latest dev',
    'Run npx shipsite.',
    'npm exec shipsite build',
    'npm exec -- shipsite build',
    'npm x shipsite build',
    'pnpx shipsite build',
    'pnpm dlx shipsite build',
    'yarn dlx shipsite build',
    'bunx shipsite build',
  ])('are found in %j', (text) => {
    expect(unsafeCalls(text)).toHaveLength(1);
  });

  it.each([
    'npx --no -- shipsite add page',
    'npx create-shipsite@latest my-website',
    'pnpm dlx create-shipsite my-website',
    'pnpm exec shipsite build',
  ])('are safe in %j', (text) => {
    expect(unsafeCalls(text)).toEqual([]);
  });

  it.each(sources)('cannot download another package in %s', (source) => {
    expect(unsafeCalls(read(source))).toEqual([]);
  });

  it('only name commands the CLI has, as found in its sources', () => {
    expect(commands).toEqual(expect.arrayContaining(['dev', 'build', 'add', 'validate']));
    expect(kinds).toEqual(['page', 'blog']);
    expect(unknownCommands('npx --no -- shipsite generate, then shipsite build')).toEqual(['generate']);
    expect(unknownCommands('shipsite add pages, shipsite add page <name>, shipsite add <kind>')).toEqual(['add pages']);
  });

  it.each(sources)('only name commands the CLI has in %s', (source) => {
    expect(unknownCommands(read(source))).toEqual([]);
  });

  it('only run scripts that new projects of both templates have', () => {
    expect(scripts).toEqual(expect.arrayContaining(['dev', 'build', 'validate']));
    expect(unknownScripts('npm run preview, pnpm run check, npm run build')).toEqual(['preview', 'check']);
  });

  it.each(sources)('only run scripts of new projects in %s', (source) => {
    expect(unknownScripts(read(source))).toEqual([]);
  });

  it.each(['custom', 'shipsite'])('are safe and exist in the AI instructions of the %s template', (template) => {
    const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-npx-'));
    dirs.push(rootDir);
    generateAiConfig({
      rootDir,
      shipSiteDir: join(rootDir, '.shipsite'),
      srcDir: join(rootDir, '.shipsite', 'src'),
      config: { name: 'Example', template },
      mode: 'build',
    });
    const files = (readdirSync(rootDir, { recursive: true }) as string[]).filter((file) =>
      statSync(join(rootDir, file)).isFile(),
    );

    expect(files).toHaveLength(6);
    for (const file of files) {
      const text = readFileSync(join(rootDir, file), 'utf-8');
      expect(unsafeCalls(text), file).toEqual([]);
      expect(unknownCommands(text), file).toEqual([]);
      expect(unknownScripts(text), file).toEqual([]);
      expect(text, file).toContain('Never leave out `--no --`');
    }
  });
});
