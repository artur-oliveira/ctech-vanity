export const MODULES: Record<string, string> = {
  'api-commons': 'github.com/artur-oliveira/ctech-go-common',
  dfe: 'github.com/artur-oliveira/ctech-dfe',
  account: 'github.com/artur-oliveira/ctech-account',
  wallet: 'github.com/artur-oliveira/ctech-wallet',
};

export function resolveModule(pathname: string): { module: string; repo: string } | null {
  const segment = pathname.split('/').filter(Boolean)[0];
  if (!segment || !(segment in MODULES)) return null;
  return { module: segment, repo: MODULES[segment] };
}
