import { allSitePages } from 'content-collections';
import { getConfig, getSiteUrl, getDefaultLocale, getLocales, type PageConfig } from './config';

/**
 * Resolve the full URL slug for a content-collections doc.
 */
function resolveDocSlug(
  doc: { slug?: string; contentFolder: string },
  fallbackSlug: string,
): string {
  if (!doc.slug) return fallbackSlug;
  if (doc.slug.includes('/')) return doc.slug;
  const folderParts = doc.contentFolder.split('/');
  const prefix =
    folderParts.length > 1 ? folderParts.slice(0, -1).join('/') + '/' : '';
  return prefix + doc.slug;
}

export function getAllPages(): PageConfig[] {
  return getConfig().pages;
}

export function getPageBySlug(
  slug: string,
  locale: string,
): PageConfig | undefined {
  const pages = getConfig().pages;

  const direct = pages.find((p) => p.slug === slug);
  if (direct) return direct;

  for (const doc of allSitePages) {
    if (doc.locale !== locale || !doc.slug) continue;
    const page = pages.find((p) => p.content === doc.contentFolder);
    const fullSlug = resolveDocSlug(doc, page?.slug ?? '');
    if (fullSlug === slug) {
      return page;
    }
  }

  return undefined;
}

export function pageExists(slug: string, locale: string): boolean {
  return !!getPageBySlug(slug, locale);
}

export function generateAllStaticParams(): {
  locale: string;
  slug?: string[];
}[] {
  const pages = getAllPages();
  const defaultLocale = getDefaultLocale();

  const siteLocales = getLocales();

  return pages.flatMap((page) => {
    return siteLocales.map((locale) => {
      // Use locale-specific doc if available, otherwise fall back to default
      const doc =
        allSitePages.find(
          (d) => d.contentFolder === page.content && d.locale === locale,
        ) ||
        allSitePages.find(
          (d) => d.contentFolder === page.content && d.locale === defaultLocale,
        );
      const resolvedSlug = doc ? resolveDocSlug(doc, page.slug) : page.slug;

      return {
        locale,
        slug: resolvedSlug ? resolvedSlug.split('/') : undefined,
      };
    });
  });
}

export function getPagesByType(type: string): PageConfig[] {
  return getConfig().pages.filter((p) => p.type === type);
}

const noIndexTypes = new Set(['legal']);
const noIndexSlugs = new Set(['thank-you']);

function getDefaultLocaleDoc(page: PageConfig) {
  const defaultLocale = getDefaultLocale();
  return allSitePages.find(
    (d) => d.contentFolder === page.content && d.locale === defaultLocale,
  );
}

/**
 * Check if a page asks search engines not to index it, because of its type,
 * its slug, or `noindex` in the default-locale content doc. A page without such
 * a doc is excluded if any doc of a used locale says `noindex`.
 */
export function isNoIndexPage(page: PageConfig): boolean {
  if (noIndexTypes.has(page.type) || noIndexSlugs.has(page.slug)) return true;
  const defaultDoc = getDefaultLocaleDoc(page);
  // Docs of locales that the site does not use are never published
  const locales = getLocales();
  const docs = defaultDoc
    ? [defaultDoc]
    : allSitePages.filter((d) => d.contentFolder === page.content && locales.includes(d.locale));
  return docs.some((doc) => doc.noindex === true);
}

/**
 * Check if a page is hidden (excluded from navigation and sitemap).
 * Reads the `hidden` field from the default-locale content doc.
 */
export function isHiddenPage(page: PageConfig): boolean {
  return getDefaultLocaleDoc(page)?.hidden === true;
}

/**
 * Check if a page should be excluded from search engine indexing.
 */
export function isExcludedFromIndex(page: PageConfig): boolean {
  return isNoIndexPage(page) || isHiddenPage(page);
}

export function buildCanonicalUrl(locale: string, slug: string): string {
  const defaultLocale = getDefaultLocale();
  const prefix = locale === defaultLocale ? '' : `/${locale}`;
  const path = slug ? `/${slug}` : '';
  return `${getSiteUrl()}${prefix}${path}`;
}

export function resolvePageHref(enSlug: string, locale: string): string {
  const pages = getConfig().pages;
  const defaultLocale = getDefaultLocale();
  const page = pages.find((p) => p.slug === enSlug);
  if (!page) {
    return enSlug ? `/${enSlug}` : '/';
  }

  const pageLocales = page.locales || [defaultLocale];
  if (!pageLocales.includes(locale)) {
    if (locale === defaultLocale) {
      return enSlug ? `/${enSlug}` : '/';
    }
    return resolvePageHref(enSlug, defaultLocale);
  }

  const doc = allSitePages.find(
    (d) => d.contentFolder === page.content && d.locale === locale,
  );
  const resolvedSlug = doc ? resolveDocSlug(doc, page.slug) : page.slug;

  const localePrefix = locale === defaultLocale ? '' : `/${locale}`;
  return resolvedSlug
    ? `${localePrefix}/${resolvedSlug}`
    : localePrefix || '/';
}

export function generateNavLinks(locale: string): Record<string, string> {
  const links: Record<string, string> = {};
  for (const page of getConfig().pages) {
    links[page.slug] = resolvePageHref(page.slug, locale);
  }
  return links;
}

export function generateAlternatePathMap(): Record<
  string,
  Record<string, string>
> {
  const map: Record<string, Record<string, string>> = {};
  const defaultLocale = getDefaultLocale();

  for (const page of getConfig().pages) {
    const pageLocales = page.locales || [defaultLocale];
    const alternates: Record<string, string> = {};

    for (const locale of pageLocales) {
      alternates[locale] = resolvePageHref(page.slug, locale);
    }

    for (const href of Object.values(alternates)) {
      map[href] = alternates;
    }
  }

  return map;
}

export function getAlternateUrls(page: PageConfig): Record<string, string> {
  const languages: Record<string, string> = {};
  const defaultLocale = getDefaultLocale();
  const pageLocales = page.locales || [defaultLocale];

  for (const loc of pageLocales) {
    const doc = allSitePages.find(
      (d) => d.contentFolder === page.content && d.locale === loc,
    );
    const resolvedSlug = doc ? resolveDocSlug(doc, page.slug) : page.slug;
    languages[loc] = buildCanonicalUrl(loc, resolvedSlug);
  }

  languages['x-default'] =
    languages[defaultLocale] || buildCanonicalUrl(defaultLocale, page.slug);
  return languages;
}
