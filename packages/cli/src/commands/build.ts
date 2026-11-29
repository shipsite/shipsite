import { join } from 'path';
import { existsSync, readFileSync } from 'fs';
import { spawn } from 'child_process';
import { prepareWorkspace } from '../workspace/index.js';
import { resolveNextBin } from '../workspace/resolve-next.js';
import { isStaticExport } from '../workspace/static-export.js';
import { exportDefaultLocaleToRoot } from '../workspace/export-root.js';
import { resolveI18n } from '../workspace/i18n-config.js';

export async function build() {
  const rootDir = process.cwd();
  const configPath = join(rootDir, 'shipsite.json');

  console.log('\n  Building ShipSite...\n');

  // Validate content files
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));
  console.log(`  Config valid: ${config.name}`);

  let missingFiles = 0;
  for (const page of config.pages || []) {
    const locales = page.locales || [config.i18n?.defaultLocale || 'en'];
    for (const locale of locales) {
      const mdxPath = join(rootDir, 'content', page.content, `${locale}.mdx`);
      if (!existsSync(mdxPath)) {
        console.error(`  Missing: content/${page.content}/${locale}.mdx`);
        missingFiles++;
      }
    }
  }

  if (missingFiles > 0) {
    console.error(`\n  ${missingFiles} content file(s) missing. Aborting build.`);
    process.exit(1);
  }
  console.log(`  All content files present`);

  if (isStaticExport('build')) {
    const { defaultLocale, localePrefix } = resolveI18n(config);
    if (localePrefix === 'always') {
      console.error(
        '\n  A static export does not work with i18n.localePrefix "always": canonical links,\n' +
          '  navigation and sitemap put the default locale at the root, so links would be broken.\n' +
          '  Use "as-needed" in shipsite.json.',
      );
      process.exit(1);
    }

    const pages: { content: string }[] = config.pages || [];
    const hasDefaultContent = pages.some((page) =>
      existsSync(join(rootDir, 'content', page.content, `${defaultLocale}.mdx`)),
    );
    if (pages.length > 0 && !hasDefaultContent) {
      console.error(
        `\n  No page has content in the default locale "${defaultLocale}", so a static export would\n` +
          '  have no start page. Check i18n.defaultLocale in shipsite.json and the content files.',
      );
      process.exit(1);
    }
  }

  const shipSiteDir = await prepareWorkspace(rootDir, 'build');

  console.log('\n  Running next build...\n');
  const { command, args } = resolveNextBin(rootDir);
  const nextBuild = spawn(command, [...args, 'build'], {
    cwd: shipSiteDir,
    stdio: 'inherit',
    env: { ...process.env, SHIPSITE_ROOT: rootDir },
  });

  nextBuild.on('close', (code) => {
    if (code === 0) {
      if (isStaticExport('build')) {
        const outDir = join(rootDir, '.next');
        try {
          exportDefaultLocaleToRoot(outDir, config, join(rootDir, 'public'));
        } catch (error) {
          console.error(`\n  ${(error as Error).message}`);
          console.error('\n  Build failed');
          process.exit(1);
        }
        console.log(`\n  Static site written to ${outDir}`);
      }
      console.log('\n  Build complete!');
    } else {
      console.error('\n  Build failed');
    }
    // `code` is null if the build was killed
    process.exit(code ?? 1);
  });
}
