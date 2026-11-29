import { join } from 'path';
import { existsSync, writeFileSync } from 'fs';
import { isStaticExport } from '../static-export.js';
import type { GeneratorContext } from '../types.js';

export function generateNextConfig(ctx: GeneratorContext): void {
  const userNextConfigExtensions = ['ts', 'mjs', 'js'];
  const userNextConfig = userNextConfigExtensions.find((ext) =>
    existsSync(join(ctx.rootDir, `next.config.${ext}`)),
  );

  const userConfigImportPath = userNextConfig === 'ts'
    ? '../next.config'
    : `../next.config.${userNextConfig}`;
  const userConfigImport = userNextConfig
    ? `import userConfig from '${userConfigImportPath}';\n`
    : '';
  const userConfigSpread = userNextConfig ? '  ...userConfig,\n' : '';
  const isExport = isStaticExport(ctx.mode);
  const distDirLine = ctx.mode === 'build' ? "  distDir: '../.next',\n" : '';
  const outputLine = isExport ? "  output: 'export',\n" : '';
  // Without SHIPSITE_OUTPUT the build keeps the proxy and does not move the default locale
  const exportCheck = userNextConfig && ctx.mode === 'build' && !isExport
    ? `if (nextConfig.output === 'export') {
  throw new Error(
    "output: 'export' in next.config.${userNextConfig} does not work on its own. " +
      'Remove it and run: SHIPSITE_OUTPUT=export shipsite build',
  );
}

`
    : '';

  writeFileSync(
    join(ctx.shipSiteDir, 'next.config.ts'),
    `import createNextIntlPlugin from 'next-intl/plugin';
import { withContentCollections } from '@content-collections/next';
import type { NextConfig } from 'next';
${userConfigImport}
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
${userConfigSpread}${outputLine}${distDirLine}  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    resolveAlias: {
      'content-collections': './.content-collections/generated',
    },
  },
};

${exportCheck}export default withContentCollections(withNextIntl(nextConfig));
`,
  );
}
