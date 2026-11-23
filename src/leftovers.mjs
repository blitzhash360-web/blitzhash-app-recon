// Well-known files any visitor can request. Each is ONE plain GET; nothing is sent or changed.
// A hit only counts if it differs from the site's normal "not found" page (SPA catch-all aware).

export const PATHS = [
  { path: '/.git/HEAD', level: 'high', title: 'Your git folder is downloadable',
    test: (b) => /^ref:\s*refs\//.test(b.trim()) || /^[a-f0-9]{40}\s*$/.test(b.trim()),
    impact: 'A stranger can rebuild your source code and its full history, including any key ever committed.' },
  { path: '/.git/config', level: 'high', title: 'Your git config is downloadable',
    test: (b) => /\[core\]/.test(b) && /repositoryformatversion/.test(b),
    impact: 'A stranger can rebuild your source code and its full history.' },
  ...['/.env', '/.env.local', '/.env.production', '/.env.development'].map((path) => ({
    path, level: 'high', title: `Your ${path.slice(1)} file is public`,
    test: (b) => /^\s*[A-Z][A-Z0-9_]{2,}\s*=/m.test(b) && !/<html|<!doctype/i.test(b),
    impact: 'Environment files hold your passwords and API keys. Anyone can download them.' })),
  { path: '/.DS_Store', level: 'medium', title: 'A .DS_Store file is public',
    test: (b) => b.includes('Bud1'),
    impact: 'It lists file and folder names on the server, which helps a stranger find hidden files.' },
  ...['/swagger.json', '/openapi.json', '/v3/api-docs', '/api/swagger.json', '/api/openapi.json'].map((path) => ({
    path, level: 'medium', title: `Your full API map is public (${path})`,
    test: (b) => /"(swagger|openapi)"\s*:\s*"/.test(b),
    impact: 'It lists every endpoint and parameter of your backend: a ready-made map for an attacker.' })),
  ...['/docs', '/api-docs', '/swagger-ui.html', '/swagger', '/redoc'].map((path) => ({
    path, level: 'medium', title: `An interactive API console is public (${path})`,
    test: (b) => /swagger-ui|redoc|SwaggerUIBundle/i.test(b),
    impact: 'Anyone can browse and try your backend endpoints from a web page.' })),
  { path: '/graphql', level: 'info', title: 'A GraphQL endpoint answers strangers',
    test: (b, r) => r.status !== 404 && /graphql|must provide query|"errors"\s*:/i.test(b),
    impact: 'Normal for GraphQL apps. It is only safe if every field checks who is asking.' },
  { path: '/phpinfo.php', level: 'high', title: 'A phpinfo page is public',
    test: (b) => /phpinfo\(\)|PHP Version/i.test(b),
    impact: 'It shows server paths, versions and sometimes passwords set as environment variables.' },
  { path: '/server-status', level: 'medium', title: 'The web server status page is public',
    test: (b) => /Apache Server Status|Server uptime/i.test(b),
    impact: 'It shows live visitor addresses and URLs being requested right now.' },
  { path: '/wp-json/wp/v2/users', level: 'medium', title: 'Anyone can list your WordPress usernames',
    test: (b) => /^\s*\[\s*\{[\s\S]*"slug"\s*:/.test(b),
    impact: 'Half of a login is the username. This hands it out, which makes password guessing easier.' },
  { path: '/admin', level: 'info', title: 'An /admin page loads for strangers',
    test: (b, r) => r.status === 200,
    impact: 'Often just a login screen, which is fine. Worth confirming it never shows data before sign-in.' },
  { path: '/.well-known/security.txt', level: 'good', title: 'security.txt is published',
    test: (b) => /^\s*contact\s*:/im.test(b),
    impact: 'Good: people who find a problem know how to tell you.' },
];

// Developer error pages: shown on the site's normal 404 page.
export const DEBUG_PAGE = [
  [/You're seeing this error because you have <code>DEBUG = True/i, 'Django debug mode is on'],
  [/Traceback \(most recent call last\)/, 'Python error details are shown to visitors'],
  [/Werkzeug Debugger/i, 'The Flask/Werkzeug debugger is on'],
  [/Whoops! There was an error|Ignition/i, 'Laravel debug pages are on'],
  [/webpack-internal:\/\/|__nextjs_original-stack-frame|nextjs-portal/i, 'A development build is running in production'],
  [/at [\w.<>]+ \((?:\/(?:home|var|usr|app|srv|opt)\/[^)]+|[A-Z]:\\[^)]+):\d+:\d+\)/, 'Server file paths and stack traces are shown to visitors'],
];

export function sameAsBaseline(res, base) {
  if (!base || res.status !== base.status) return false;
  if (res.body === base.body) return true;
  const a = res.body.length;
  const b = base.body.length;
  return a > 200 && Math.abs(a - b) / Math.max(a, b) < 0.03;
}
