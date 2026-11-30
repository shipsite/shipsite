import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { delimiter, dirname, join } from 'path';
import { load } from 'js-yaml';

interface Step {
  name?: string;
  run?: string;
  'working-directory'?: string;
}

const root = new URL('../../../', import.meta.url);
const workflow = load(readFileSync(new URL('.github/workflows/release.yml', root), 'utf-8')) as {
  jobs: { publish: { steps: Step[] } };
};
const { steps } = workflow.jobs.publish;
const manifests = ['core', 'components', 'cli', 'create-shipsite'].map((name) => `packages/${name}/package.json`);

const publishing = steps.filter(({ run }) => run?.includes('publish'));

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'shipsite-release-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// Notes every call, and knows only the two commands that a publishing step may use
const fakeNpm = `#!/bin/sh
echo "$*" >> "$NPM_LOG"
case "$1" in
  view) echo "$VIEW_OUTPUT"; exit "$VIEW_STATUS" ;;
  publish) exit "$PUBLISH_STATUS" ;;
esac
exit 1
`;

/** Runs the script of a publishing step in a copy of its package, with the fake npm */
function runStep(step: Step, { view = '', viewStatus = 0, publishStatus = 0, version = '1.2.3' } = {}) {
  const dir = tempDir();
  const folder = step['working-directory'] ?? '';
  const manifest = JSON.parse(readFileSync(new URL(`${folder}/package.json`, root), 'utf-8'));
  mkdirSync(join(dir, folder), { recursive: true });
  writeFileSync(join(dir, folder, 'package.json'), JSON.stringify({ ...manifest, version }));
  cpSync(new URL('.github/scripts/', root), join(dir, '.github/scripts'), { recursive: true });

  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), fakeNpm, { mode: 0o755 });
  symlinkSync(process.execPath, join(bin, 'node'));
  const log = join(dir, 'npm.log');
  writeFileSync(log, '');

  const { status, stdout } = spawnSync('bash', ['-e', '-c', step.run ?? ''], {
    cwd: join(dir, folder),
    encoding: 'utf-8',
    // Nothing of the real environment: the fake npm comes first, and there is no token
    env: {
      PATH: [bin, '/usr/bin', '/bin'].join(delimiter),
      VERSION: '1.2.3',
      NPM_LOG: log,
      VIEW_OUTPUT: view,
      VIEW_STATUS: String(viewStatus),
      PUBLISH_STATUS: String(publishStatus),
    },
  });
  const calls = readFileSync(log, 'utf-8').split('\n').filter(Boolean);
  const spec = `${manifest.name}@1.2.3`;
  return { status, stdout, calls, spec };
}

describe('release.yml', () => {
  // The step is a bash script
  it.skipIf(process.platform === 'win32')('sets the version, and the range of core where a package depends on it', () => {
    const dir = tempDir();
    for (const manifest of manifests) {
      mkdirSync(dirname(join(dir, manifest)), { recursive: true });
      copyFileSync(new URL(manifest, root), join(dir, manifest));
    }
    const step = steps.find(({ name }) => name === 'Update package versions');
    const script = step?.run?.replaceAll('${{ env.VERSION }}', '1.2.3') ?? '';

    // The script calls `node`
    const PATH = `${dirname(process.execPath)}${delimiter}${process.env.PATH}`;
    execFileSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...process.env, PATH } });

    const ranges: Record<string, string> = {};
    for (const manifest of manifests) {
      const { name, version, dependencies } = JSON.parse(readFileSync(join(dir, manifest), 'utf-8'));
      expect(version, name).toBe('1.2.3');
      const range = dependencies?.['@shipsite.dev/core'];
      if (range) ranges[name] = range;
    }
    expect(ranges).toEqual({ '@shipsite.dev/cli': '^1.2.3' });
  });

  it('publishes the CLI only after npm serves core and components', () => {
    const order = steps.flatMap((step) => {
      if (publishing.includes(step)) return [step['working-directory']];
      return step.name === 'Wait until npm serves the new core and components' ? ['wait'] : [];
    });

    expect(order).toEqual([
      'packages/core',
      'packages/components',
      'wait',
      'packages/cli',
      'packages/create-shipsite',
    ]);
  });
});

// The steps run a bash script
describe.skipIf(process.platform === 'win32')('release.yml publishing', () => {
  describe.each(publishing)('$name', (step) => {
    const view = (spec: string) => `view ${spec} version --prefer-online`;
    const publish = 'publish --provenance --access public';

    it('skips a version that npm already has, and says so in one line', () => {
      const { status, stdout, calls, spec } = runStep(step, { view: '1.2.3' });

      expect(calls).toEqual([view(spec)]);
      expect(stdout).toBe(`${spec} is already on npm: skipping it\n`);
      expect(status).toBe(0);
    });

    it.each([
      ['the version is missing', { viewStatus: 1 }],
      ['the check fails', { viewStatus: 7 }],
      ['npm view prints nothing', {}],
      ['npm view prints another version', { view: '1.2.30' }],
    ])('publishes once if %s', (_, npm) => {
      const { status, calls, spec } = runStep(step, npm);

      expect(calls).toEqual([view(spec), publish]);
      expect(status).toBe(0);
    });

    it('fails if npm publish fails, without a second try', () => {
      const { status, calls, spec } = runStep(step, { viewStatus: 1, publishStatus: 1 });

      expect(calls).toEqual([view(spec), publish]);
      expect(status).toBe(1);
    });

    it('publishes no other version than the one of the release', () => {
      const { status, calls } = runStep(step, { version: '1.2.4', viewStatus: 1 });

      expect(calls).toEqual([]);
      expect(status).toBe(1);
    });
  });
});
