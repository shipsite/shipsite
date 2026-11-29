import { describe, it, expect, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { runValidation } from '../commands/validate';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** The errors `validate` reports for a blog article with these frontmatter lines. */
function errorsFor(frontmatter: string[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'shipsite-validate-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'content', 'blog', 'post'), { recursive: true });
  writeFileSync(
    join(dir, 'shipsite.json'),
    JSON.stringify({
      blog: { authors: { default: {} } },
      pages: [{ slug: 'blog/post', type: 'blog-article', content: 'blog/post' }],
    }),
  );
  writeFileSync(
    join(dir, 'content', 'blog', 'post', 'en.mdx'),
    ['---', ...frontmatter, '---', '', '<BlogArticle>', '</BlogArticle>', ''].join('\n'),
  );
  return runValidation(dir, { a11y: false }).errors.map((error) => error.message);
}

const complete = ['title: "Title"', 'description: "Description."', 'author: default', 'readingTime: 3'];

describe('frontmatter in validate', () => {
  it.each(['date: 2024-01-15', 'date: "2024-01-15"'])('accepts %s', (date) => {
    expect(errorsFor([...complete, date])).toEqual([]);
  });

  it('reports a date in another format', () => {
    expect(errorsFor([...complete, 'date: 15.01.2024'])).toEqual([
      'Invalid date format "15.01.2024" (expected YYYY-MM-DD)',
    ]);
  });

  it.each([[''], ['# only a comment'], ['title: [unclosed']])(
    'reports missing frontmatter for %j',
    (line) => {
      expect(errorsFor([line])).toEqual(['Missing frontmatter']);
    },
  );
});
