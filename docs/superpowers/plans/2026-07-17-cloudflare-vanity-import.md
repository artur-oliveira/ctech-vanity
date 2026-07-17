# Cloudflare Vanity Go-Import Redirector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Serve `go-import` meta-tag redirects on `aoctech.app/<module>` so `go get aoctech.app/<module>` resolves to the real GitHub repo, with zero AWS infra and zero cost (Cloudflare Workers free tier).

**Architecture:** Single Cloudflare Worker bound to route `aoctech.app/*`. A static map (`MODULES`) resolves the first path segment to a GitHub repo. Requests with `?go-get=1` (the Go tool's discovery request) get back a minimal HTML page with a `go-import` meta tag; all other requests to a known module path get a 302 redirect to the GitHub repo (so a human clicking the link lands somewhere useful); unknown paths get 404.

**Tech Stack:** Cloudflare Workers, TypeScript, Wrangler CLI, Vitest.

## Global Constraints

- Domain `aoctech.app` DNS is already on Cloudflare (per user) — no DNS migration needed, only a Worker route.
- Must stay on Cloudflare Workers free tier — no paid features (Durable Objects, KV, cron) needed or allowed for this.
- Module registry: `api-commons` → `github.com/artur-oliveira/ctech-go-common`, `dfe` → `github.com/artur-oliveira/ctech-dfe`, `account` → `github.com/artur-oliveira/ctech-account`, `wallet` → `github.com/artur-oliveira/ctech-wallet`. (`ctech-go-common` doesn't exist yet — that's a separate plan; this Worker must still serve a correct redirect for it today, since deploy order doesn't matter for a static map.)
- Go vanity import spec: response must echo back `aoctech.app/<module>` (not the full requested subpath) in the `go-import` content — Go's tooling walks up the path itself trying parent prefixes, so matching on the first path segment alone is correct and sufficient for arbitrary subpackages (e.g. `aoctech.app/api-commons/cache`).

---

### Task 1: Module registry + resolver function

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `src/modules.ts`
- Test: `src/modules.test.ts`

**Interfaces:**
- Produces: `MODULES: Record<string, string>` (module name → `github.com/owner/repo`, no scheme/prefix)
- Produces: `resolveModule(pathname: string): { module: string; repo: string } | null` — `pathname` is the raw URL path (e.g. `/api-commons/cache`); returns the matched module name and its repo, or `null` if the first path segment isn't in `MODULES`.

- [ ] **Step 1: Init package.json**

```bash
cd /home/artur/Documents/Projects/Ctech/ctech-vanity
npm init -y
npm install -D typescript vitest wrangler @cloudflare/workers-types
```

Edit `package.json` scripts block to:
```json
{
  "scripts": {
    "test": "vitest run",
    "dev": "wrangler dev",
    "deploy": "wrangler deploy"
  }
}
```

- [ ] **Step 2: tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2021",
    "module": "ES2022",
    "moduleResolution": "Bundler",
    "strict": true,
    "types": ["@cloudflare/workers-types"],
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Write the failing test**

`src/modules.test.ts`:
```typescript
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
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run`
Expected: FAIL with `Cannot find module './modules'` (file doesn't exist yet)

- [ ] **Step 5: Write minimal implementation**

`src/modules.ts`:
```typescript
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
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run`
Expected: PASS (6 tests)

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json src/modules.ts src/modules.test.ts
git commit -m "feat: add vanity import module registry and resolver"
```

---

### Task 2: Worker fetch handler

**Files:**
- Create: `src/index.ts`
- Create: `wrangler.toml`

**Interfaces:**
- Consumes: `MODULES`, `resolveModule` from `./modules` (Task 1)
- Produces: default-exported Worker `fetch` handler (Cloudflare Workers entrypoint contract)

- [ ] **Step 1: wrangler.toml**

```toml
name = "ctech-vanity"
main = "src/index.ts"
compatibility_date = "2026-07-17"

routes = [
  { pattern = "aoctech.app/*", zone_name = "aoctech.app" }
]
```

- [ ] **Step 2: Write src/index.ts**

```typescript
import { resolveModule } from './modules';

function goImportPage(module: string, repo: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="go-import" content="aoctech.app/${module} git https://${repo}">
</head>
<body>go get aoctech.app/${module}</body>
</html>`;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const match = resolveModule(url.pathname);

    if (!match) {
      return new Response('not found', { status: 404 });
    }

    if (url.searchParams.get('go-get') === '1') {
      return new Response(goImportPage(match.module, match.repo), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    return Response.redirect(`https://${match.repo}`, 302);
  },
};
```

- [ ] **Step 3: Local smoke test via wrangler dev**

Run: `npx wrangler dev --port 8787` (leave running in background)

Then in another shell:
```bash
curl -s "http://localhost:8787/api-commons?go-get=1"
```
Expected output contains: `<meta name="go-import" content="aoctech.app/api-commons git https://github.com/artur-oliveira/ctech-go-common">`

```bash
curl -s -o /dev/null -w "%{http_code} -> %{redirect_url}\n" "http://localhost:8787/dfe"
```
Expected: `302 -> https://github.com/artur-oliveira/ctech-dfe`

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8787/nope"
```
Expected: `404`

Stop `wrangler dev` (Ctrl+C) once all three checks pass.

- [ ] **Step 4: Commit**

```bash
git add src/index.ts wrangler.toml
git commit -m "feat: serve go-import vanity redirects from Cloudflare Worker"
```

---

### Task 3: Deploy and verify against the real domain

**Files:**
- None (deploy step only)

**Interfaces:**
- Consumes: Task 2's deployed Worker

- [ ] **Step 1: Authenticate wrangler against the Cloudflare account that owns aoctech.app**

Run: `npx wrangler login`
Expected: opens browser OAuth flow, then prints `Successfully logged in.`

- [ ] **Step 2: Deploy**

Run: `npx wrangler deploy`
Expected: prints a deployed route line ending in `aoctech.app/*`

- [ ] **Step 3: Verify all four modules live**

```bash
for m in api-commons dfe account wallet; do
  echo "== $m =="
  curl -s "https://aoctech.app/$m?go-get=1" | grep go-import
done
```
Expected: four lines, each a `<meta name="go-import" ...>` tag matching the module map in `src/modules.ts`.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://aoctech.app/nope"
```
Expected: `404`

- [ ] **Step 4: Commit deploy confirmation**

No code change — nothing to commit. If `wrangler.toml` needed edits to match the real zone name/account, commit those:

```bash
git add wrangler.toml
git commit -m "chore: confirm wrangler.toml zone config for aoctech.app" --allow-empty
```

---

## Self-Review

**Spec coverage:** Task 1 covers the module registry + resolution logic (constraint: 4 named modules, subpath resolution). Task 2 covers the actual go-import HTML response + redirect behavior. Task 3 covers deploy + end-to-end verification against the real domain. `ctech-go-common` not existing yet is explicitly called out as fine (Global Constraints) since the map is static regardless of deploy order of the target repos.

**Placeholder scan:** No TBD/TODO — every step has literal file content and literal expected command output.

**Type consistency:** `resolveModule` return shape (`{ module, repo }`) used identically in `modules.test.ts` and `index.ts`. `MODULES` keys (`api-commons`, `dfe`, `account`, `wallet`) consistent across Task 1 and Task 3's verification loop.
