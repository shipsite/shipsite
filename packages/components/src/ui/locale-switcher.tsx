'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useShipSite, useAlternateLinks } from '../context/ShipSiteProvider';

export function LocaleSwitcher() {
  const { locale, locales, defaultLocale } = useShipSite();
  const alternatePathMap = useAlternateLinks();
  const pathname = usePathname();

  if (locales.length <= 1) return null;

  // Normalize pathname: with localePrefix:"as-needed", usePathname() may
  // include the default locale prefix on the server (e.g. /en or /en/page)
  // but alternatePathMap uses paths without it (e.g. / or /page). With
  // trailingSlash:true it also ends in a slash.
  let normalizedPathname = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPathname === `/${defaultLocale}`) {
    normalizedPathname = '/';
  } else if (normalizedPathname.startsWith(`/${defaultLocale}/`)) {
    normalizedPathname = normalizedPathname.slice(defaultLocale.length + 1);
  }

  // Find the alternatePathMap entry where the current locale's path matches
  const entries = Object.values(alternatePathMap);
  let alternates = entries.find((entry) => entry[locale] === normalizedPathname);

  // A page without a version in this language is also served under its prefix,
  // with the content of the default language
  if (!alternates && normalizedPathname.startsWith(`/${locale}/`)) {
    const defaultPath = normalizedPathname.slice(locale.length + 1);
    alternates = entries.find((entry) => entry[defaultLocale] === defaultPath);
  }

  return (
    <div className="flex items-center gap-1.5 text-xs">
      {locales.map((loc, i) => {
        // The default locale has no prefix: a static export has no page there
        const href = alternates?.[loc] ?? (loc === defaultLocale ? '/' : `/${loc}`);
        const isActive = loc === locale;

        return (
          <React.Fragment key={loc}>
            {i > 0 && <span className="text-muted-foreground">·</span>}
            {isActive ? (
              <span className="font-semibold text-foreground uppercase">
                {loc}
              </span>
            ) : (
              <a
                href={href}
                onClick={() => {
                  document.cookie = `NEXT_LOCALE=${loc}; path=/; max-age=31536000; SameSite=Lax`;
                }}
                className="text-muted-foreground hover:text-foreground transition-colors uppercase"
              >
                {loc}
              </a>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
