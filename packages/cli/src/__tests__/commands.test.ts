import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { spawn, type ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { build } from '../commands/build';
import { dev } from '../commands/dev';

vi.mock('child_process', () => ({ spawn: vi.fn() }));
vi.mock('../workspace/index.js', () => ({ prepareWorkspace: vi.fn(async () => '.shipsite') }));

let tempDir: string;
let rootDir: string;
let child: EventEmitter;
let errors: string[];
let messages: string[];
let signalListeners: NodeJS.SignalsListener[];

class Exit extends Error {
  constructor(readonly code: number | undefined) {
    super(`process.exit(${code})`);
  }
}

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'shipsite-commands-'));
  rootDir = tempDir;
  child = new EventEmitter();
  errors = [];
  messages = [];
  signalListeners = process.listeners('SIGINT');
  vi.mocked(spawn).mockReset().mockReturnValue(child as ChildProcess);
  vi.spyOn(process, 'cwd').mockReturnValue(rootDir);
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Exit(code as number | undefined);
  });
  vi.spyOn(console, 'log').mockImplementation((message) => void messages.push(String(message)));
  vi.spyOn(console, 'error').mockImplementation((message) => void errors.push(String(message)));
});

afterEach(() => {
  for (const listener of process.listeners('SIGINT')) {
    if (!signalListeners.includes(listener)) process.removeListener('SIGINT', listener);
  }
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(tempDir, { recursive: true, force: true });
});

function write(file: string, content = file): void {
  mkdirSync(dirname(join(rootDir, file)), { recursive: true });
  writeFileSync(join(rootDir, file), content);
}

function writeConfig(localePrefix = 'as-needed'): void {
  const i18n = { defaultLocale: 'de', locales: ['de', 'en'], localePrefix };
  write('shipsite.json', JSON.stringify({ name: 'Example', i18n, pages: [] }));
}

/** End the process that was spawned and return the exit code of the command. */
function close(code: number | null, signal: NodeJS.Signals | null = null): number | undefined {
  try {
    child.emit('close', code, signal);
  } catch (error) {
    if (error instanceof Exit) return error.code;
    throw error;
  }
  throw new Error('The command did not exit');
}

const output = (file: string) => join(rootDir, '.next', file);

describe('shipsite build', () => {
  beforeEach(() => {
    // What `next build` leaves behind for an export, including a copy of public/
    for (const file of ['.next/de.html', '.next/de/pricing.html', '.next/en.html']) write(file);
    for (const file of ['public/de/brochure.pdf', '.next/de/brochure.pdf']) write(file);
    writeConfig();
  });

  it('moves the default locale to the root after an export build', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    await build();

    expect(close(0)).toBe(0);

    expect(readFileSync(output('index.html'), 'utf-8')).toBe('.next/de.html');
    expect(existsSync(output('pricing.html'))).toBe(true);
    expect(existsSync(output('de/brochure.pdf'))).toBe(true);
    expect(existsSync(output('brochure.pdf'))).toBe(false);
    expect(messages).toContain(`\n  Static site written to ${join(rootDir, '.next')}`);
    expect(messages).toContain('\n  Build complete!');
  });

  it('moves nothing after a normal build', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    await build();

    expect(close(0)).toBe(0);

    expect(existsSync(output('de.html'))).toBe(true);
    expect(existsSync(output('index.html'))).toBe(false);
  });

  it('fails if the default locale cannot be moved', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    write('.next/index.html');
    await build();

    expect(close(0)).toBe(1);

    expect(errors.join('\n')).toContain('index.html (from de.html)');
    expect(messages).not.toContain('\n  Build complete!');
    expect(existsSync(output('de.html'))).toBe(true);
    expect(existsSync(output('pricing.html'))).toBe(false);
  });

  it.each([
    [1, 1],
    [130, 130],
    [null, 1],
  ])('ends a build that ended with %s with %s', async (code, expected) => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    await build();

    expect(close(code, code === null ? 'SIGKILL' : null)).toBe(expected);

    expect(existsSync(output('de.html'))).toBe(true);
    expect(messages).not.toContain('\n  Build complete!');
  });

  it('refuses a static export with localePrefix always before Next.js starts', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    writeConfig('always');

    await expect(build()).rejects.toMatchObject({ code: 1 });

    expect(errors.join('\n')).toContain('localePrefix "always"');
    expect(errors.join('\n')).toContain('as-needed');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('allows localePrefix always for a normal build', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    writeConfig('always');
    await build();

    expect(spawn).toHaveBeenCalled();
    expect(close(0)).toBe(0);
  });
});

describe('shipsite build without content in the default locale', () => {
  function writePages(...locales: string[]): void {
    const i18n = { defaultLocale: 'fr', locales: ['fr', 'en'] };
    const pages = [
      { slug: '', content: 'landing', locales: ['en'] },
      { slug: 'pricing', content: 'pricing', locales },
    ];
    write('shipsite.json', JSON.stringify({ name: 'Example', i18n, pages }));
    write('content/landing/en.mdx');
    for (const locale of locales) write(`content/pricing/${locale}.mdx`);
  }

  it('stops a static export before Next.js starts', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    writePages('en');

    await expect(build()).rejects.toMatchObject({ code: 1 });

    expect(errors.join('\n')).toContain('default locale "fr"');
    expect(errors.join('\n')).toContain('i18n.defaultLocale');
    expect(errors.join('\n')).toContain('content files');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('allows a static export if one page has it', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    writePages('en', 'fr');
    await build();

    expect(spawn).toHaveBeenCalled();
  });

  it('allows a normal build', async () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    writePages('en');
    await build();

    expect(spawn).toHaveBeenCalled();
  });
});

describe('shipsite dev', () => {
  it.each([
    [0, null, 0],
    [2, null, 2],
    [null, 'SIGINT', 0],
    [null, 'SIGKILL', 1],
  ] as const)('ends with code %s and signal %s as %s', async (code, signal, expected) => {
    await dev();

    expect(close(code, signal)).toBe(expected);
  });
});

describe('the Next.js that build and dev start', () => {
  beforeEach(() => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    // Deeper than the search goes up, so that it never finds a Next.js of this machine
    rootDir = join(tempDir, ...'abcdefghijk');
    vi.mocked(process.cwd).mockReturnValue(rootDir);
    writeConfig();
  });

  it.each([
    ['build', build],
    ['dev', dev],
  ] as const)('is never installed by %s', async (name, run) => {
    await run();

    expect(spawn).toHaveBeenCalledWith('npx', ['--no', '--', 'next', name], expect.anything());
    expect(errors.join('\n')).toContain('`next` is not installed in this project');
  });

  it('is the one of the project if there is one', async () => {
    write('node_modules/.bin/next');
    await build();

    const next = join(rootDir, 'node_modules', '.bin', 'next');
    expect(spawn).toHaveBeenCalledWith(next, ['build'], expect.anything());
    expect(errors).toEqual([]);
  });

  it('is also found in a folder above the project', async () => {
    // As in a workspace, where the packages are installed at its root
    write('../../../node_modules/.bin/next');
    await build();

    const next = join(rootDir, '..', '..', '..', 'node_modules', '.bin', 'next');
    expect(spawn).toHaveBeenCalledWith(next, ['build'], expect.anything());
    expect(errors).toEqual([]);
  });
});
