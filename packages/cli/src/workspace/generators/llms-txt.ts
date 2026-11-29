import { join } from 'path';
import { mkdirSync, writeFileSync } from 'fs';
import { hasPublicFile } from '../public-file.js';
import type { GeneratorContext } from '../types.js';

export function generateLlmsTxt(ctx: GeneratorContext): void {
  // Opt-out check
  if (ctx.config.seo?.llmsTxt === false) return;

  writeTextRoute(ctx, 'llms.txt', 'generateLlmsTxt');
  writeTextRoute(ctx, 'llms-full.txt', 'generateLlmsFullTxt');
}

/** Write the route handler for `/<name>`, which serves the result of `generator`. */
function writeTextRoute(ctx: GeneratorContext, name: string, generator: string): void {
  if (hasPublicFile(ctx.rootDir, name)) return;

  mkdirSync(join(ctx.srcDir, 'app', name), { recursive: true });
  writeFileSync(
    join(ctx.srcDir, 'app', name, 'route.ts'),
    `import { ${generator} } from '@shipsite.dev/core/llms-txt';

export const dynamic = 'force-static';

export function GET() {
  const content = ${generator}();
  return new Response(content, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
`,
  );
}
