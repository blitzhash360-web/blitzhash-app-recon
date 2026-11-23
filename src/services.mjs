// Fingerprints for third-party services a browser bundle talks to.
// level: what it means for a founder when the BROWSER talks to it directly.

const S = (name, kind, re, level, note) => ({ name, kind, re, level, note });

export const SERVICES = [
  S('OpenAI', 'AI provider', /(^|\.)api\.openai\.com$/, 'medium',
    'Your browser talks straight to OpenAI. That usually means the API key is in the browser too, so anyone can use it.'),
  S('Anthropic', 'AI provider', /(^|\.)api\.anthropic\.com$/, 'medium',
    'Your browser talks straight to Anthropic. That usually means the API key is in the browser too.'),
  S('Google Gemini', 'AI provider', /^generativelanguage\.googleapis\.com$/, 'medium',
    'Your browser talks straight to Gemini. Anyone who copies the key can bill usage to you.'),
  S('Groq', 'AI provider', /^api\.groq\.com$/, 'medium', 'Browser calls an AI API directly; the key is likely public.'),
  S('Mistral', 'AI provider', /^api\.mistral\.ai$/, 'medium', 'Browser calls an AI API directly; the key is likely public.'),
  S('OpenRouter', 'AI provider', /^openrouter\.ai$/, 'medium', 'Browser calls an AI API directly; the key is likely public.'),
  S('Replicate', 'AI provider', /^api\.replicate\.com$/, 'medium', 'Browser calls an AI API directly; the key is likely public.'),
  S('ElevenLabs', 'AI provider', /^api\.elevenlabs\.io$/, 'medium', 'Browser calls an AI API directly; the key is likely public.'),
  S('Neon', 'Database', /\.neon\.tech$/, 'medium', 'Your database is reached from the browser. Safe only if every query is limited to the signed-in user.'),
  S('PlanetScale', 'Database', /\.psdb\.cloud$/, 'medium', 'Your database is reached from the browser.'),
  S('Upstash', 'Database', /\.upstash\.io$/, 'medium', 'Redis/queue called from the browser; its token is likely public.'),
  S('MongoDB Atlas', 'Database', /(realm|data)\.mongodb(-api)?\.com$/, 'medium', 'Database API called from the browser.'),
  S('Hasura', 'Database API', /\.hasura\.app$/, 'info', 'GraphQL over your database. Safe only if its permissions are tight.'),
  S('Supabase', 'Database + auth', /\.supabase\.(co|in)$/, 'info',
    'Normal for Supabase apps. Your data is only as safe as your database access rules.'),
  S('Firebase', 'Database + auth', /(firebaseio\.com|firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|\.firebaseapp\.com)$/, 'info',
    'Normal for Firebase apps. Your data is only as safe as your security rules.'),
  S('Convex', 'Database', /\.convex\.(cloud|site)$/, 'info', 'Normal for Convex apps; access is decided in your functions.'),
  S('Appwrite', 'Database + auth', /(^|\.)appwrite\.io$/, 'info', 'Normal for Appwrite apps; check collection permissions.'),
  S('PocketBase', 'Database + auth', /\.pockethost\.io$/, 'info', 'Normal for PocketBase; check collection API rules.'),
  S('Stripe', 'Payments', /(^|\.)(api|js|m)\.stripe\.com$/, 'info', 'Normal. Card details go to Stripe, not to you.'),
  S('PayPal', 'Payments', /(^|\.)paypal\.com$/, 'info', 'Payments widget.'),
  S('Lemon Squeezy', 'Payments', /lemonsqueezy\.com$/, 'info', 'Payments widget.'),
  S('Clerk', 'Auth', /(clerk\.accounts\.dev|clerk\.com|\.clerk\.[a-z.]+)$/, 'info', 'Hosted sign-in.'),
  S('Auth0', 'Auth', /\.auth0\.com$/, 'info', 'Hosted sign-in.'),
  S('AWS Cognito', 'Auth', /cognito-(idp|identity)\.[a-z0-9-]+\.amazonaws\.com$/, 'info', 'Hosted sign-in.'),
  S('AWS API Gateway', 'Backend API', /\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/, 'info', 'Your backend API on AWS. It answers anyone on the internet who calls it.'),
  S('AWS Lambda URL', 'Backend API', /\.lambda-url\.[a-z0-9-]+\.on\.aws$/, 'info', 'A Lambda reachable by anyone with the URL.'),
  S('Cloudflare Workers', 'Backend API', /\.workers\.dev$/, 'info', 'A Worker on its default address. Anyone can call it, outside your main domain\'s protections.'),
  S('Vercel deployment', 'Preview / dev address', /\.vercel\.app$/, 'info', 'A *.vercel.app address in your code. Preview builds are often less protected than production.'),
  S('Netlify deployment', 'Preview / dev address', /\.netlify\.app$/, 'info', 'A *.netlify.app address in your code.'),
  S('Lovable preview', 'Preview / dev address', /\.lovable(project)?\.(app|dev)$/, 'info', 'A Lovable preview address in your code.'),
  S('Replit deployment', 'Preview / dev address', /\.(replit\.app|replit\.dev|repl\.co)$/, 'info', 'A Replit address in your code.'),
  S('Render', 'Backend API', /\.onrender\.com$/, 'info', 'A backend on Render, reachable directly.'),
  S('Railway', 'Backend API', /\.(up\.railway\.app|railway\.app)$/, 'info', 'A backend on Railway, reachable directly.'),
  S('Fly.io', 'Backend API', /\.fly\.dev$/, 'info', 'A backend on Fly, reachable directly.'),
  S('Heroku', 'Backend API', /\.herokuapp\.com$/, 'info', 'A backend on Heroku, reachable directly.'),
  S('Local dev server', 'Preview / dev address', /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/, 'info', 'A localhost address shipped to production: a leftover from development.'),
  S('Algolia', 'Search', /\.algolia(net)?\.(net|io)$|algolianet\.com$/, 'info', 'Search API. Fine with a search-only key.'),
  S('Google Analytics / Tag Manager', 'Analytics', /(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)$/, 'info', 'Tracks visitors. Needs a cookie notice for EU/UK visitors.'),
  S('PostHog', 'Analytics', /posthog\.com$/, 'info', 'Product analytics. Can record sessions, so check what it captures.'),
  S('Segment', 'Analytics', /segment\.(com|io)$/, 'info', 'Sends visitor data to other tools.'),
  S('Mixpanel', 'Analytics', /mixpanel\.com$/, 'info', 'Product analytics.'),
  S('Hotjar', 'Analytics', /hotjar\.(com|io)$/, 'info', 'Records sessions; can capture what users type.'),
  S('Microsoft Clarity', 'Analytics', /clarity\.ms$/, 'info', 'Records sessions; can capture what users type.'),
  S('Meta Pixel', 'Analytics', /connect\.facebook\.net$/, 'info', 'Shares visitor data with Meta.'),
  S('Sentry', 'Error tracking', /sentry\.io$/, 'info', 'Error reports. Check they do not include personal data.'),
  S('Intercom', 'Support chat', /intercom(cdn)?\.(io|com)$/, 'info', 'Support widget.'),
  S('Crisp', 'Support chat', /crisp\.chat$/, 'info', 'Support widget.'),
];

// Hosts that appear in bundles as docs, namespaces or library noise, not real calls.
const NOISE = /(^|\.)(w3\.org|schema\.org|reactjs\.org|react\.dev|github\.com|githubusercontent\.com|mozilla\.org|developer\.mozilla\.org|npmjs\.(com|org)|nextjs\.org|vercel\.com|vitejs\.dev|tailwindcss\.com|jquery\.com|fb\.me|example\.(com|org)|stackoverflow\.com|wikipedia\.org|json-schema\.org|purl\.org|xmlsoap\.org|openxmlformats\.org|adobe\.com|apple\.com|creativecommons\.org|opensource\.org|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|googleapis\.com\/css|gstatic\.com|svelte\.dev|vuejs\.org|angular\.io|lodash\.com|feross\.org|tc39\.es|whatwg\.org|ietf\.org|momentjs\.com|radix-ui\.com|supabase\.com|stripe\.com\/docs|firebase\.google\.com|google\.com|youtube\.com|twitter\.com|x\.com|linkedin\.com|facebook\.com|instagram\.com|t\.co|bit\.ly)$/;

export function isNoiseHost(host) {
  return NOISE.test(host);
}

export function identifyService(host) {
  return SERVICES.find((s) => s.re.test(host)) || null;
}
