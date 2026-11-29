export function isStaticExport(mode: 'dev' | 'build'): boolean {
  return mode === 'build' && process.env.SHIPSITE_OUTPUT === 'export';
}
