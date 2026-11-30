import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { generateProjectFiles } from '../scaffold';

const templates = ['shipsite', 'custom'] as const;

function files(template: (typeof templates)[number]): Map<string, string> {
  const generated = generateProjectFiles({ projectName: 'site', template, cliVersion: '1.2.3' });
  return new Map(generated.map(({ path, content }) => [path, content]));
}

const packageJson = (template: (typeof templates)[number]) => JSON.parse(files(template).get('package.json')!);

const DEV_DEPENDENCIES = ['@tailwindcss/postcss', '@types/node', '@types/react', 'tailwindcss', 'typescript'];

const DEPENDENCIES = {
  shipsite: [
    '@radix-ui/react-accordion',
    '@radix-ui/react-dialog',
    '@radix-ui/react-slot',
    '@shipsite.dev/cli',
    '@shipsite.dev/components',
    '@shipsite.dev/core',
    'class-variance-authority',
    'clsx',
    'lucide-react',
    'next',
    'next-themes',
    'react',
    'react-dom',
    'tailwind-merge',
    'tw-animate-css',
  ],
  custom: [
    '@content-collections/core',
    '@content-collections/next',
    '@shipsite.dev/cli',
    '@shipsite.dev/core',
    'next',
    'next-intl',
    'next-mdx-remote',
    'react',
    'react-dom',
    'remark-gfm',
    'zod',
  ],
};

describe.each(templates)('a new %s project', (template) => {
  it('has all the packages it needs, and no others', () => {
    const { dependencies, devDependencies } = packageJson(template);
    expect(Object.keys(dependencies).sort()).toEqual(DEPENDENCIES[template]);
    expect(Object.keys(devDependencies).sort()).toEqual(DEV_DEPENDENCIES);
  });

  // With `incremental`, which `composite` turns on too, TypeScript 7.0 can miss a type error after
  // a global declaration changed
  it('does not turn on incremental type checks', () => {
    const { compilerOptions } = JSON.parse(files(template).get('tsconfig.json') ?? '{}');
    expect(compilerOptions?.incremental).toBeUndefined();
    expect(compilerOptions?.composite).toBeUndefined();
  });
});

it('a new custom project has a tsconfig.json', () => {
  expect(files('custom').has('tsconfig.json')).toBe(true);
});

const published = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../../${name}/package.json`, import.meta.url), 'utf-8'));

// An exact version would keep sites from React's fixes, and React DOM only works with the same React
describe.each([
  ['a new shipsite project', () => packageJson('shipsite')],
  ['a new custom project', () => packageJson('custom')],
  ['core', () => published('core')],
  ['components', () => published('components')],
])('React in %s', (_, read) => {
  it('accepts newer versions, the same for react and react-dom', () => {
    const { dependencies } = read();
    expect(dependencies.react).toMatch(/^\^/);
    expect(dependencies['react-dom']).toBe(dependencies.react);
  });
});
