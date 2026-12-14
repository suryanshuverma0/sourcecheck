// Vercel entry point for the hosted SourceCheck MCP server. Built from ../src by `npm run build`.
import { buildDeps } from '../dist/runtime.js';
import { createPublicHandler } from '../dist/httpApp.js';

const hosts = [
  ...(process.env.SOURCECHECK_ALLOWED_HOSTS ?? '').split(','),
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
]
  .map((h) => h?.trim())
  .filter(Boolean);

const handler = createPublicHandler(buildDeps('http'), { allowedHosts: hosts });

export default function sourcecheck(req, res) {
  return handler(req, res);
}
