import type { Config } from './config.js';
import type { HttpClient } from './net/http.js';

export interface Deps {
  http: HttpClient;
  config: Config;
}

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const TTL = {
  metadata: 7 * DAY,
  retraction: DAY,
  url: HOUR,
} as const;
