import { describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { usePathname } from 'next/navigation';
import { ShipSiteProvider, type ShipSiteContextValue } from '../src/context/ShipSiteProvider';
import { LocaleSwitcher } from '../src/ui/locale-switcher';

vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

// As generateAlternatePathMap() of core builds it, with `en` as default locale
const pages = [
  { en: '/', de: '/de' },
  { en: '/pricing', de: '/de/preise' },
  { en: '/only-english' },
  { de: '/de/nur-deutsch' },
];
const alternatePathMap = Object.fromEntries(
  pages.flatMap((page) => Object.values(page).map((href) => [href, page])),
);

/** Where the switcher on `pathname` links to, by locale. */
function links(pathname: string, locale: string): Record<string, string> {
  vi.mocked(usePathname).mockReturnValue(pathname);
  const value = {
    locale,
    locales: ['en', 'de', 'fr'],
    defaultLocale: 'en',
    alternatePathMap,
  } as unknown as ShipSiteContextValue;
  const html = renderToStaticMarkup(
    createElement(ShipSiteProvider, { value, children: createElement(LocaleSwitcher) }),
  );
  return Object.fromEntries(
    [...html.matchAll(/<a href="([^"]*)"[^>]*>(\w+)<\/a>/g)].map(([, href, loc]) => [loc, href]),
  );
}

describe('LocaleSwitcher', () => {
  it.each([
    ['/', 'en', { de: '/de', fr: '/fr' }],
    ['/en', 'en', { de: '/de', fr: '/fr' }],
    ['/de', 'de', { en: '/', fr: '/fr' }],
    ['/pricing', 'en', { de: '/de/preise', fr: '/fr' }],
    ['/en/pricing', 'en', { de: '/de/preise', fr: '/fr' }],
    ['/de/preise', 'de', { en: '/pricing', fr: '/fr' }],
  ])('links to the matching page from %s', (pathname, locale, expected) => {
    expect(links(pathname, locale)).toEqual(expected);
  });

  it.each([
    ['/en/', 'en', { de: '/de', fr: '/fr' }],
    ['/de/', 'de', { en: '/', fr: '/fr' }],
    ['/pricing/', 'en', { de: '/de/preise', fr: '/fr' }],
    ['/de/preise/', 'de', { en: '/pricing', fr: '/fr' }],
  ])('finds the matching page with a trailing slash: %s', (pathname, locale, expected) => {
    expect(links(pathname, locale)).toEqual(expected);
  });

  it('links to the start pages from a page that only has the default locale', () => {
    expect(links('/only-english', 'en')).toEqual({ de: '/de', fr: '/fr' });
  });

  it('links to the root for the default locale from a page that does not have it', () => {
    expect(links('/de/nur-deutsch', 'de')).toEqual({ en: '/', fr: '/fr' });
  });

  it('links to the root for the default locale from an unknown path', () => {
    expect(links('/de/unknown', 'de')).toEqual({ en: '/', fr: '/fr' });
  });

  it.each(['/de/only-english', '/de/only-english/'])(
    'finds the default page from its fallback under another prefix: %s',
    (pathname) => {
      expect(links(pathname, 'de')).toEqual({ en: '/only-english', fr: '/fr' });
    },
  );
});
