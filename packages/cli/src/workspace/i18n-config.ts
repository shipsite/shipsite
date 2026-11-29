export interface I18nConfig {
  defaultLocale: string;
  locales: string[];
  localePrefix: 'as-needed' | 'always' | 'never';
}

export function resolveI18n(config: {
  i18n?: Partial<I18nConfig>;
  pages?: { locales?: string[] }[];
}): I18nConfig {
  if (config.i18n) {
    return {
      defaultLocale: config.i18n.defaultLocale || 'en',
      locales: config.i18n.locales || ['en'],
      localePrefix: config.i18n.localePrefix || 'as-needed',
    };
  }

  // Derive i18n config from pages if not explicitly set
  const locales = [...new Set((config.pages || []).flatMap((p) => p.locales || ['en']))];
  return { defaultLocale: locales[0] || 'en', locales, localePrefix: 'as-needed' };
}
