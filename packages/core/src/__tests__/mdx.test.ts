import { describe, it, expect, vi, beforeEach } from 'vitest';

const { docs } = vi.hoisted(() => ({ docs: [] as Record<string, unknown>[] }));

vi.mock('content-collections', () => ({ allSitePages: docs }));
vi.mock('next-mdx-remote/rsc', () => ({ compileMDX: vi.fn(async () => ({ content: null })) }));

import { getPageContent } from '../mdx';

beforeEach(() => {
  docs.length = 0;
});

function doc(locale: string, noindex?: boolean) {
  return { contentFolder: 'draft', locale, noindex, title: 'Title', description: 'Description', body: { raw: '' } };
}

describe('getPageContent', () => {
  it('returns noindex of the requested locale', async () => {
    docs.push(doc('en'), doc('de', true));

    expect((await getPageContent('draft', 'de')).frontmatter.noindex).toBe(true);
    expect((await getPageContent('draft', 'en')).frontmatter.noindex).toBeUndefined();
  });
});
