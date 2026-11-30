import { join, dirname } from 'path';
import { existsSync } from 'fs';

/**
 * Resolve the next binary path by walking up from rootDir.
 * Returns the absolute path to the next binary, or falls back to `npx --no --`, which
 * runs a Next.js that is already on the machine and never installs one.
 */
export function resolveNextBin(rootDir: string): { command: string; args: string[] } {
  let searchDir = rootDir;
  for (let i = 0; i < 10; i++) {
    const candidate = join(searchDir, 'node_modules', '.bin', 'next');
    if (existsSync(candidate)) {
      return { command: candidate, args: [] };
    }
    const parent = dirname(searchDir);
    if (parent === searchDir) break;
    searchDir = parent;
  }
  console.error(
    '  `next` is not installed in this project: add it to package.json if it is missing, and install the dependencies again.',
  );
  return { command: 'npx', args: ['--no', '--', 'next'] };
}
