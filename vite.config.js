import { defineConfig } from 'vite';

// 배포본에만 넣는 보안 정책: 이 페이지는 자기 파일과 Anthropic API 외에는 연결하지 못한다.
const CSP = [
  "default-src 'self'",
  "connect-src 'self' https://api.anthropic.com",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig(({ command }) => ({
  base: './',
  build: { target: 'esnext' },
  plugins: [
    {
      name: 'qbl-csp',
      transformIndexHtml(html) {
        if (command !== 'build') return html;
        return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
      },
    },
  ],
}));
