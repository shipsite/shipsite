import { describe, expect, it } from 'vitest';
import { generateProjectFiles } from '../scaffold';

const templates = ['shipsite', 'custom'] as const;

function files(template: (typeof templates)[number]): Map<string, string> {
  const generated = generateProjectFiles({ projectName: 'site', template, cliVersion: '1.2.3' });
  return new Map(generated.map(({ path, content }) => [path, content]));
}

describe.each(templates)('a new %s project', (template) => {
  // With `incremental`, TypeScript 7.0 can miss a type error after a global declaration changed
  it('does not turn on incremental type checks', () => {
    const tsconfig = files(template).get('tsconfig.json');
    expect(JSON.parse(tsconfig ?? '{}').compilerOptions?.incremental).toBeUndefined();
  });
});

it('a new custom project has a tsconfig.json', () => {
  expect(files('custom').has('tsconfig.json')).toBe(true);
});
