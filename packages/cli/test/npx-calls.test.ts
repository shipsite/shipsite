import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateAiConfig } from '../src/workspace/generators/ai-config';

// An unrelated npm package is also called `shipsite`. Where ours is not installed, only `--no`
// keeps npx from downloading and running that one.
function unsafeCalls(text: string): string[] {
  const calls = text.match(/\bnpx(?:[ \t]+-\S+)*[ \t]+shipsite(?![\w-]|\.\w)/g) ?? [];
  return calls.filter((call) => call !== 'npx --no shipsite');
}

const sources = [
  'README.md',
  'CONTRIBUTING.md',
  'skills/shipsite/SKILL.md',
  'packages/cli/src/workspace/generators/ai-config.ts',
  'packages/components/components.json',
  'packages/create-shipsite/src/index.ts',
  'packages/create-shipsite/src/scaffold.ts',
];

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('npx calls of the CLI', () => {
  it.each(['npx shipsite build', 'npx -y shipsite build', 'npx shipsite@latest dev', 'Run npx shipsite.'])(
    'are found in %j',
    (text) => {
      expect(unsafeCalls(text)).toHaveLength(1);
    },
  );

  it.each(['npx --no shipsite add page', 'npx create-shipsite@latest my-website', 'pnpm exec shipsite build'])(
    'are safe in %j',
    (text) => {
      expect(unsafeCalls(text)).toEqual([]);
    },
  );

  it.each(sources)('all have --no in %s', (source) => {
    expect(unsafeCalls(readFileSync(new URL(`../../../${source}`, import.meta.url), 'utf-8'))).toEqual([]);
  });

  it.each(['custom', 'shipsite'])('all have --no in the AI instructions of the %s template', (template) => {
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
      expect(text, file).toContain('Never leave out `--no`');
    }
  });
});
