import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { add } from '../commands/add';
import { PLACEHOLDER_IMAGE } from '../placeholder-image';

let rootDir: string | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  if (rootDir) rmSync(rootDir, { recursive: true, force: true });
});

describe('shipsite add blog', () => {
  it('writes the placeholder that is never used as share image', async () => {
    rootDir = mkdtempSync(join(tmpdir(), 'shipsite-add-'));
    writeFileSync(join(rootDir, 'shipsite.json'), JSON.stringify({ pages: [] }));
    vi.spyOn(process, 'cwd').mockReturnValue(rootDir);
    vi.spyOn(console, 'log').mockImplementation(() => {});

    await add(['blog', 'First post']);

    const article = readFileSync(join(rootDir, 'content/blog/first-post/en.mdx'), 'utf-8');
    expect(article).toContain(`image: "${PLACEHOLDER_IMAGE}"`);
  });
});
