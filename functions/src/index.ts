import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { createApiApp } from '../../api/_app';

const tmdbApiKey = defineSecret('TMDB_API_KEY');
const appPin = defineSecret('APP_PIN');
const sessionSecret = defineSecret('SESSION_SECRET');

const secretParams = {
  TMDB_API_KEY: tmdbApiKey,
  APP_PIN: appPin,
  SESSION_SECRET: sessionSecret,
} as const;

const app = createApiApp({
  getSecret: (name) => secretParams[name].value(),
});

export const api = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 3,
    secrets: [tmdbApiKey, appPin, sessionSecret],
  },
  app
);
