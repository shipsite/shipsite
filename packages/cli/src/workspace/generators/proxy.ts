import { join } from 'path';
import { writeFileSync } from 'fs';
import { isStaticExport } from '../static-export.js';
import type { GeneratorContext } from '../types.js';

export function generateProxy(ctx: GeneratorContext): void {
  // Next.js cannot run a proxy in a static export
  if (isStaticExport(ctx.mode)) return;

  const locales = ctx.config.i18n?.locales || ['en'];
  const defaultLocale = ctx.config.i18n?.defaultLocale || 'en';
  const localePrefix = ctx.config.i18n?.localePrefix || 'as-needed';

  writeFileSync(
    join(ctx.srcDir, 'proxy.ts'),
    `import { createShipSiteProxy } from '@shipsite.dev/core/proxy';
import slugMap from '../slug-map.json';

const proxy = createShipSiteProxy({
  locales: ${JSON.stringify(locales)},
  defaultLocale: '${defaultLocale}',
  localePrefix: '${localePrefix}',
  slugMap: slugMap as Record<string, Record<string, string>>,
});

export default proxy;

// Next.js requires config to be a static object literal (not imported)
export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\\\..*).*)'],
};
`,
  );
}
