export function isStaticExport(mode: 'dev' | 'build'): boolean {
  // `set SHIPSITE_OUTPUT=export && ...` on Windows keeps the space before `&&`
  return mode === 'build' && process.env.SHIPSITE_OUTPUT?.trim() === 'export';
}
