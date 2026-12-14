import { homedir } from 'node:os';
import { join } from 'node:path';

export const VERSION = '1.0.0';
export const PROJECT_URL = 'https://github.com/suryanshuverma0/sourcecheck';
/** Maintainer contact used for API etiquette (Crossref polite pool, NCBI, Unpaywall) when the user sets none. */
export const DEFAULT_CONTACT_EMAIL = 'suryanshuverma.dev@gmail.com';

export interface Config {
  contactEmail: string;
  openAlexApiKey?: string;
  cacheEnabled: boolean;
  cacheDir: string;
  allowPrivateNetwork: boolean;
  requestTimeoutMs: number;
  toolTimeoutMs: number;
  maxRetries: number;
  userAgent: string;
}

const EMAIL_RE = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/;

function clean(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  const t = v.trim();
  // Unresolved placeholders such as "${user_config.contact_email}" mean "not set".
  if (t === '' || t.startsWith('${')) return undefined;
  return t;
}

function bool(v: string | undefined, dflt: boolean): boolean {
  const t = clean(v)?.toLowerCase();
  if (t === undefined) return dflt;
  if (['1', 'true', 'yes', 'on'].includes(t)) return true;
  if (['0', 'false', 'no', 'off'].includes(t)) return false;
  throw new Error(`Invalid boolean value "${v}". Use true or false.`);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const email = clean(env.SOURCECHECK_CONTACT_EMAIL);
  if (email !== undefined && !EMAIL_RE.test(email)) {
    throw new Error(`SOURCECHECK_CONTACT_EMAIL is not a valid email address: "${email}"`);
  }
  const contactEmail = email ?? DEFAULT_CONTACT_EMAIL;
  const dataDir = clean(env.CLAUDE_PLUGIN_DATA);
  const cacheDir =
    clean(env.SOURCECHECK_CACHE_DIR) ??
    (dataDir ? join(dataDir, 'cache') : join(homedir(), '.cache', 'sourcecheck'));
  return {
    contactEmail,
    openAlexApiKey: clean(env.SOURCECHECK_OPENALEX_API_KEY),
    cacheEnabled: bool(env.SOURCECHECK_CACHE, true),
    cacheDir,
    allowPrivateNetwork: bool(env.SOURCECHECK_ALLOW_PRIVATE_NETWORK, false),
    requestTimeoutMs: 10_000,
    toolTimeoutMs: 45_000,
    maxRetries: 3,
    userAgent: `SourceCheck/${VERSION} (+${PROJECT_URL}; mailto:${contactEmail})`,
  };
}
