import { existsSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Whether the project has its own `public/<name>`. That file wins, so the route
 * with the same address must not be generated.
 */
export function hasPublicFile(rootDir: string, name: string): boolean {
  const publicDir = join(rootDir, 'public');
  // The exact name: on macOS and Windows, `existsSync` also finds `Robots.txt`
  return (
    existsSync(publicDir) &&
    readdirSync(publicDir).includes(name) &&
    statSync(join(publicDir, name), { throwIfNoEntry: false })?.isFile() === true
  );
}
