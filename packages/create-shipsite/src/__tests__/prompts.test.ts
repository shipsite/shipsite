import { beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'fs';
import { resolve } from 'path';
import * as p from '@clack/prompts';

// The user takes the default template, and leaves at the question after the color
const cancelled = vi.hoisted(() => Symbol('cancelled'));

vi.mock('@clack/prompts', () => ({
  intro: vi.fn(),
  cancel: vi.fn(),
  text: vi.fn(async () => ''),
  select: vi.fn(async () => 'shipsite'),
  multiselect: vi.fn(async () => cancelled),
  isCancel: (value: unknown) => value === cancelled,
}));
vi.mock('fs', async (importOriginal) => ({ ...(await importOriginal<typeof import('fs')>()), existsSync: vi.fn() }));
vi.mock('child_process', () => ({ execSync: vi.fn(), spawn: vi.fn() }));

let name: p.TextOptions;
let color: p.TextOptions;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // Ends the questions like the real exit, with an error that index.ts logs
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit');
  });
  await import('../index');
  await vi.waitFor(() => expect(exit).toHaveBeenCalled());
  [name, color] = vi.mocked(p.text).mock.calls.map(([options]) => options) as [p.TextOptions, p.TextOptions];
});

// Enter on an empty field gives the default value, which has to be what the placeholder shows
describe('the questions of create-shipsite', () => {
  it('take the shown name on Enter', () => {
    expect(name.defaultValue).toBe('my-website');
    expect(name.placeholder).toBe(name.defaultValue);
  });

  it('check the folder of the default name on Enter', () => {
    vi.mocked(existsSync).mockReturnValue(false);
    expect(name.validate!('')).toBeUndefined();

    vi.mocked(existsSync).mockImplementation((path) => path === resolve('my-website'));
    expect(name.validate!('')).toBe('Directory already exists');
    expect(name.validate!('other')).toBeUndefined();
  });

  it('take the shown color on Enter', () => {
    expect(color.defaultValue).toBe('#059669');
    expect(color.placeholder).toBe(color.defaultValue);
  });
});
