import { describe, it, expect } from 'vitest';
import { MODULES, resolveModule } from './modules';

describe('resolveModule', () => {
  it('resolves a top-level module path', () => {
    expect(resolveModule('/api-commons')).toEqual({
      module: 'api-commons',
      repo: 'github.com/artur-oliveira/ctech-go-common',
    });
  });

  it('resolves a subpackage path to its parent module', () => {
    expect(resolveModule('/api-commons/cache')).toEqual({
      module: 'api-commons',
      repo: 'github.com/artur-oliveira/ctech-go-common',
    });
  });

  it('resolves dfe, account, and wallet', () => {
    expect(resolveModule('/dfe')?.repo).toBe('github.com/artur-oliveira/ctech-dfe');
    expect(resolveModule('/account')?.repo).toBe('github.com/artur-oliveira/ctech-account');
    expect(resolveModule('/wallet')?.repo).toBe('github.com/artur-oliveira/ctech-wallet');
  });

  it('returns null for an unknown module', () => {
    expect(resolveModule('/nope')).toBeNull();
  });

  it('returns null for the root path', () => {
    expect(resolveModule('/')).toBeNull();
  });

  it('has exactly the four known modules', () => {
    expect(Object.keys(MODULES).sort()).toEqual(['account', 'api-commons', 'dfe', 'wallet']);
  });
});
