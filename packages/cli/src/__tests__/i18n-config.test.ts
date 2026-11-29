import { describe, it, expect } from 'vitest';
import { resolveI18n } from '../workspace/i18n-config';

describe('resolveI18n', () => {
  it('uses the i18n config', () => {
    const i18n = { defaultLocale: 'de', locales: ['de', 'en'], localePrefix: 'always' as const };

    expect(resolveI18n({ i18n, pages: [{ locales: ['en'] }] })).toEqual(i18n);
  });

  it('fills in missing i18n fields', () => {
    expect(resolveI18n({ i18n: {} })).toEqual({
      defaultLocale: 'en',
      locales: ['en'],
      localePrefix: 'as-needed',
    });
  });

  it('takes the first page locale as default without i18n', () => {
    expect(resolveI18n({ pages: [{ locales: ['de'] }, { locales: ['en', 'de'] }] })).toEqual({
      defaultLocale: 'de',
      locales: ['de', 'en'],
      localePrefix: 'as-needed',
    });
  });

  it('counts a page without locales as en', () => {
    expect(resolveI18n({ pages: [{}, { locales: ['de'] }] }).defaultLocale).toBe('en');
  });

  it('falls back to en without pages', () => {
    expect(resolveI18n({}).defaultLocale).toBe('en');
  });
});
