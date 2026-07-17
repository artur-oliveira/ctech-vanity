import { resolveModule } from './modules';

const HOST = 'gopkg.aoctech.app';

function goImportPage(module: string, repo: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="go-import" content="${HOST}/${module} git https://${repo}">
</head>
<body>go get ${HOST}/${module}</body>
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
