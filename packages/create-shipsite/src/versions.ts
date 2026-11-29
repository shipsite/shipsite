/**
 * The version ranges that new projects get. A test fails if one of them allows a version that
 * core, components or the example do not allow.
 */
export const DEPENDENCY_VERSIONS = {
  '@content-collections/core': '^0.15.3',
  '@content-collections/next': '^0.2.11',
  '@radix-ui/react-accordion': '^1.3.1',
  '@radix-ui/react-dialog': '^1.3.1',
  '@radix-ui/react-slot': '^1.5.0',
  '@tailwindcss/postcss': '^4.3.5',
  // The Node version of new projects. core and components follow the oldest one they support.
  '@types/node': '^24',
  '@types/react': '^19.3.3',
  'class-variance-authority': '^0.7.1',
  clsx: '^2.1.1',
  'lucide-react': '^1.83.0',
  next: '^16.4.6',
  'next-intl': '^4.16.2',
  'next-mdx-remote': '^6.0.0',
  'next-themes': '^0.4.6',
  react: '^19.3.1',
  'react-dom': '^19.3.1',
  'remark-gfm': '^4.0.1',
  'tailwind-merge': '^3.7.1',
  tailwindcss: '^4.3.5',
  'tw-animate-css': '^1.4.0',
  typescript: '^7.0.2',
  zod: '^4.6.7',
} as const;

/** The given packages with their ranges, in the given order, for a `package.json`. */
export function versionsOf(...names: (keyof typeof DEPENDENCY_VERSIONS)[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, DEPENDENCY_VERSIONS[name]]));
}
