import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock config module before importing pages
vi.mock('../config', () => ({
  getConfig: vi.fn(() => ({
    url: 'https://example.com',
    i18n: { defaultLocale: 'en', locales: ['en', 'de'], localePrefix: 'as-needed' },
    pages: [],
  })),
  getSiteUrl: vi.fn(() => 'https://example.com'),
  getDefaultLocale: vi.fn(() => 'en'),
  getLocales: vi.fn(() => ['en', 'de']),
}));

const { docs } = vi.hoisted(() => ({ docs: [] as Record<string, unknown>[] }));

vi.mock('content-collections', () => ({
  allSitePages: docs,
}));

import { isNoIndexPage, isHiddenPage, isExcludedFromIndex, buildCanonicalUrl } from '../pages';

beforeEach(() => {
  docs.length = 0;
});

// ─── isNoIndexPage ─────────────────────────────────────────────

describe('isNoIndexPage', () => {
  it('returns true for legal page type', () => {
    expect(isNoIndexPage({ slug: 'privacy', type: 'legal', content: 'privacy' })).toBe(true);
    expect(isNoIndexPage({ slug: 'terms', type: 'legal', content: 'terms' })).toBe(true);
  });

  it('returns true for thank-you slug', () => {
    expect(isNoIndexPage({ slug: 'thank-you', type: 'page', content: 'thank-you' })).toBe(true);
  });

  it('returns false for regular pages', () => {
    expect(isNoIndexPage({ slug: 'pricing', type: 'page', content: 'pricing' })).toBe(false);
    expect(isNoIndexPage({ slug: '', type: 'landing', content: 'landing' })).toBe(false);
    expect(isNoIndexPage({ slug: 'blog', type: 'blog-index', content: 'blog' })).toBe(false);
  });

  it('returns false for blog articles', () => {
    expect(isNoIndexPage({ slug: 'blog/my-post', type: 'blog-article', content: 'blog/my-post' })).toBe(false);
  });

  it('legal type takes precedence regardless of slug', () => {
    expect(isNoIndexPage({ slug: 'pricing', type: 'legal', content: 'pricing' })).toBe(true);
  });

  const draft = { slug: 'draft', type: 'page', content: 'draft' };

  it('returns true for noindex in the default-locale doc', () => {
    docs.push({ contentFolder: 'draft', locale: 'en', noindex: true });
    expect(isNoIndexPage(draft)).toBe(true);
  });

  it('ignores noindex in other locales', () => {
    // The other locale first: the default locale must be picked by name
    docs.push(
      { contentFolder: 'draft', locale: 'de', noindex: true },
      { contentFolder: 'draft', locale: 'en' },
    );
    expect(isNoIndexPage(draft)).toBe(false);
  });

  it('returns true if any doc says noindex and there is none for the default locale', () => {
    docs.push(
      { contentFolder: 'draft', locale: 'fr' },
      { contentFolder: 'draft', locale: 'de', noindex: true },
    );
    expect(isNoIndexPage(draft)).toBe(true);
    expect(isExcludedFromIndex(draft)).toBe(true);
  });

  it('ignores noindex in a locale that the site does not use', () => {
    docs.push(
      { contentFolder: 'draft', locale: 'it', noindex: true },
      { contentFolder: 'draft', locale: 'de' },
    );
    expect(isNoIndexPage(draft)).toBe(false);

    docs.push({ contentFolder: 'draft', locale: 'de', noindex: true });
    expect(isNoIndexPage(draft)).toBe(true);
  });

  it('returns false without a default-locale doc if no doc says noindex', () => {
    docs.push(
      { contentFolder: 'other', locale: 'de', noindex: true },
      { contentFolder: 'draft', locale: 'de' },
    );
    expect(isNoIndexPage(draft)).toBe(false);
  });

  it('ignores noindex of other pages', () => {
    docs.push({ contentFolder: 'other', locale: 'en', noindex: true });
    expect(isNoIndexPage(draft)).toBe(false);
  });

  it('keeps legal pages noindex when the doc says noindex: false', () => {
    docs.push({ contentFolder: 'draft', locale: 'en', noindex: false });
    expect(isNoIndexPage({ ...draft, type: 'legal' })).toBe(true);
  });

  it('returns false for hidden pages', () => {
    docs.push({ contentFolder: 'draft', locale: 'en', hidden: true });
    expect(isNoIndexPage(draft)).toBe(false);
  });
});

// ─── isHiddenPage / isExcludedFromIndex ────────────────────────

describe('isExcludedFromIndex', () => {
  const page = { slug: 'draft', type: 'page', content: 'draft' };

  it('excludes hidden pages', () => {
    docs.push({ contentFolder: 'draft', locale: 'en', hidden: true });
    expect(isHiddenPage(page)).toBe(true);
    expect(isExcludedFromIndex(page)).toBe(true);
  });

  it('excludes noindex pages without hiding them', () => {
    docs.push({ contentFolder: 'draft', locale: 'en', noindex: true });
    expect(isHiddenPage(page)).toBe(false);
    expect(isExcludedFromIndex(page)).toBe(true);
  });

  it('excludes legal pages', () => {
    expect(isExcludedFromIndex({ ...page, type: 'legal' })).toBe(true);
  });

  it('keeps regular pages', () => {
    docs.push(
      { contentFolder: 'draft', locale: 'de', hidden: true, noindex: true },
      { contentFolder: 'draft', locale: 'en' },
    );
    expect(isHiddenPage(page)).toBe(false);
    expect(isExcludedFromIndex(page)).toBe(false);
  });
});

// ─── buildCanonicalUrl ─────────────────────────────────────────

describe('buildCanonicalUrl', () => {
  it('builds URL for default locale without prefix', () => {
    expect(buildCanonicalUrl('en', 'pricing')).toBe('https://example.com/pricing');
  });

  it('builds URL for non-default locale with prefix', () => {
    expect(buildCanonicalUrl('de', 'pricing')).toBe('https://example.com/de/pricing');
  });

  it('builds root URL for default locale', () => {
    expect(buildCanonicalUrl('en', '')).toBe('https://example.com');
  });

  it('builds root URL for non-default locale', () => {
    expect(buildCanonicalUrl('de', '')).toBe('https://example.com/de');
  });

  it('handles nested slugs', () => {
    expect(buildCanonicalUrl('en', 'blog/my-post')).toBe('https://example.com/blog/my-post');
    expect(buildCanonicalUrl('de', 'blog/my-post')).toBe('https://example.com/de/blog/my-post');
  });
});
