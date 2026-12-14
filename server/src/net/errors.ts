export type NetErrorKind =
  | 'timeout'
  | 'dns'
  | 'network'
  | 'http'
  | 'rate_limited'
  | 'blocked_address'
  | 'invalid_url'
  | 'too_many_redirects'
  | 'robots_disallowed';

/** A network failure with a reason a person can act on. */
export class NetError extends Error {
  constructor(
    public readonly kind: NetErrorKind,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'NetError';
  }
}

export function describeError(err: unknown): string {
  if (err instanceof NetError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}
