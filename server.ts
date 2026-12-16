import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TMDB_BASE = 'https://api.themoviedb.org/3';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function getConfiguredPin(): string {
  const raw = (process.env.APP_PIN || '').trim();
  return /^\d{4}$/.test(raw) ? raw : '1234';
}

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

function signPinToken(pin: string): string {
  const issuedAt = Date.now().toString();
  const pinTag = sha256(`pin:${pin}`).toString('hex').slice(0, 12);
  const payload = `${issuedAt}.${pinTag}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyPinToken(token: string, expectedPin: string): boolean {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [issuedAt, pinTag, sig] = parts;
  if (!/^\d+$/.test(issuedAt) || !/^[a-f0-9]{12}$/.test(pinTag) || !/^[a-f0-9]{64}$/.test(sig)) {
    return false;
  }
  const expectedTag = sha256(`pin:${expectedPin}`).toString('hex').slice(0, 12);
  if (!crypto.timingSafeEqual(Buffer.from(pinTag), Buffer.from(expectedTag))) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${issuedAt}.${pinTag}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
}

function getTmdbKey(): string | null {
  const key = (process.env.TMDB_API_KEY || '').trim();
  if (!key || key === 'MY_TMDB_API_KEY') return null;
  return key;
}

async function fetchTmdbJson(endpointPath: string): Promise<any> {
  const apiKey = getTmdbKey();
  if (!apiKey) {
    const err = new Error('TMDB_API_KEY is not configured in environment secrets.');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
  const separator = endpointPath.includes('?') ? '&' : '?';
  const url = `${TMDB_BASE}${endpointPath}${separator}api_key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    const err = new Error(`TMDB request failed with status ${response.status}`);
    (err as Error & { status?: number }).status = response.status === 404 ? 404 : 502;
    throw err;
  }
  return response.json();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, tmdbConfigured: Boolean(getTmdbKey()) });
  });

  // PIN verification endpoint
  app.post('/api/pin/verify', (req: Request, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be 4 digits.' });
      return;
    }
    const configuredPin = getConfiguredPin();
    const isValid = crypto.timingSafeEqual(sha256(pin), sha256(configuredPin));
    if (!isValid) {
      res.status(401).json({ error: 'Incorrect PIN.' });
      return;
    }
    const token = signPinToken(configuredPin);
    res.json({ verified: true, token });
  });

  // PIN token validation endpoint
  app.post('/api/pin/validate', (req: Request, res: Response) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const configuredPin = getConfiguredPin();
    if (!verifyPinToken(token, configuredPin)) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true });
  });

  // 1. TMDB Multi-Search
  app.get('/api/tmdb/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.query === 'string' ? req.query.query.trim() : '';
    if (!rawQuery || rawQuery.length > 150) {
      res.status(400).json({ error: 'Query must be between 1 and 150 characters.' });
      return;
    }
    try {
      const data = await fetchTmdbJson(
        `/search/multi?query=${encodeURIComponent(rawQuery)}&include_adult=false`
      );
      const results = (Array.isArray(data?.results) ? data.results : [])
        .filter((item: any) => item.media_type === 'movie' || item.media_type === 'tv')
        .slice(0, 12)
        .map((item: any) => {
          const isAnimation = Array.isArray(item.genre_ids) && item.genre_ids.includes(16);
          const category = isAnimation
            ? 'Animation'
            : item.media_type === 'movie'
            ? 'Movie'
            : 'TV Show';
          const dateStr = item.release_date || item.first_air_date || '';
          return {
            tmdbId: Number(item.id),
            mediaType: item.media_type,
            category,
            title: String(item.title || item.name || 'Untitled'),
            posterPath: item.poster_path ? String(item.poster_path) : '',
            releaseYear: dateStr ? String(dateStr).slice(0, 4) : '',
            overview: item.overview ? String(item.overview) : '',
          };
        });
      res.json({ results });
    } catch (error: any) {
      const status = error?.status || 500;
      res.status(status).json({ error: error?.message || 'Failed to search TMDB.' });
    }
  });

  // 2. TMDB TV Show Details
  app.get('/api/tmdb/tv/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ error: 'Invalid TMDB TV ID.' });
      return;
    }
    try {
      const data = await fetchTmdbJson(`/tv/${id}`);
      const isAnimation = Array.isArray(data?.genres) && data.genres.some((g: any) => g.id === 16);
      const seasonsMap = (Array.isArray(data?.seasons) ? data.seasons : [])
        .filter((s: any) => Number(s.season_number) > 0)
        .map((s: any) => ({
          seasonNumber: Number(s.season_number),
          episodeCount: Number(s.episode_count || 0),
        }))
        .sort((a: any, b: any) => a.seasonNumber - b.seasonNumber);

      res.json({
        tmdbId: Number(data.id),
        title: String(data.name || 'Untitled'),
        posterPath: data.poster_path ? String(data.poster_path) : '',
        releaseYear: data.first_air_date ? String(data.first_air_date).slice(0, 4) : '',
        category: isAnimation ? 'Animation' : 'TV Show',
        numberOfSeasons: Number(data.number_of_seasons || seasonsMap.length || 1),
        numberOfEpisodes: Number(data.number_of_episodes || 0),
        seriesStatus: String(data.status || 'Unknown'),
        nextEpisodeToAir: data.next_episode_to_air || null,
        seasonsMap,
      });
    } catch (error: any) {
      const status = error?.status || 500;
      res.status(status).json({ error: error?.message || 'Failed to fetch TMDB TV details.' });
    }
  });

  // 3. TMDB Movie Details & Sequel Detection
  app.get('/api/tmdb/movie/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ error: 'Invalid TMDB Movie ID.' });
      return;
    }
    try {
      const data = await fetchTmdbJson(`/movie/${id}`);
      const isAnimation = Array.isArray(data?.genres) && data.genres.some((g: any) => g.id === 16);
      const collection = data?.belongs_to_collection || null;

      let collectionId: number | null = null;
      let collectionName: string | null = null;
      let sequelInfo: string | null = null;
      let hasReleasedSequel = false;
      let collectionParts: Array<{
        tmdbId: number;
        title: string;
        releaseDate: string;
        posterPath: string;
        isReleased: boolean;
      }> = [];

      if (collection && collection.id) {
        collectionId = Number(collection.id);
        collectionName = collection.name ? String(collection.name) : null;
        try {
          const colData = await fetchTmdbJson(`/collection/${collectionId}`);
          const today = new Date().toISOString().slice(0, 10);
          const rawParts = Array.isArray(colData?.parts) ? colData.parts : [];
          const sortedParts = [...rawParts].sort((a: any, b: any) => {
            const da = a.release_date || '9999-99-99';
            const db = b.release_date || '9999-99-99';
            return da.localeCompare(db);
          });

          collectionParts = sortedParts.map((p: any) => {
            const rel = p.release_date ? String(p.release_date) : '';
            return {
              tmdbId: Number(p.id),
              title: String(p.title || 'Untitled'),
              releaseDate: rel,
              posterPath: p.poster_path ? String(p.poster_path) : '',
              isReleased: Boolean(rel && rel <= today),
            };
          });

          const currentIdx = collectionParts.findIndex((p) => p.tmdbId === Number(data.id));
          if (currentIdx !== -1 && collectionParts.length > 1) {
            const nextPart = collectionParts[currentIdx + 1];
            if (nextPart) {
              const yearLabel = nextPart.releaseDate ? nextPart.releaseDate.slice(0, 4) : 'TBA';
              sequelInfo = `Part ${currentIdx + 1} of ${collectionParts.length} • Next: ${nextPart.title} (${yearLabel})`;
              hasReleasedSequel = nextPart.isReleased;
            } else {
              sequelInfo = `Part ${currentIdx + 1} of ${collectionParts.length} • Latest in ${collectionName || 'Collection'}`;
            }
          }
        } catch {
          // Non-fatal if collection fetch fails
        }
      }

      res.json({
        tmdbId: Number(data.id),
        title: String(data.title || 'Untitled'),
        posterPath: data.poster_path ? String(data.poster_path) : '',
        releaseYear: data.release_date ? String(data.release_date).slice(0, 4) : '',
        category: isAnimation ? 'Animation' : 'Movie',
        seriesStatus: String(data.status || 'Released'),
        collectionId,
        collectionName,
        sequelInfo,
        hasReleasedSequel,
        collectionParts,
      });
    } catch (error: any) {
      const status = error?.status || 500;
      res.status(status).json({ error: error?.message || 'Failed to fetch TMDB Movie details.' });
    }
  });

  // 4. TMDB Rich Details (Trailer, Cast, Synopsis & Franchise Collection)
  app.get('/api/tmdb/rich/:mediaType/:id', async (req: Request, res: Response) => {
    const mediaType = String(req.params.mediaType || '');
    const id = String(req.params.id || '');

    if (mediaType !== 'movie' && mediaType !== 'tv') {
      res.status(400).json({ error: 'Invalid mediaType. Must be movie or tv.' });
      return;
    }
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ error: 'Invalid TMDB ID.' });
      return;
    }

    try {
      const data = await fetchTmdbJson(`/${mediaType}/${id}?append_to_response=videos,credits`);

      const dateStr = mediaType === 'movie' ? data.release_date : data.first_air_date;
      const runtime =
        mediaType === 'movie'
          ? typeof data.runtime === 'number' && data.runtime > 0
            ? data.runtime
            : null
          : Array.isArray(data.episode_run_time) &&
            typeof data.episode_run_time[0] === 'number' &&
            data.episode_run_time[0] > 0
          ? data.episode_run_time[0]
          : typeof data.last_episode_to_air?.runtime === 'number' &&
            data.last_episode_to_air.runtime > 0
          ? data.last_episode_to_air.runtime
          : null;

      const genres = Array.isArray(data.genres)
        ? data.genres
            .map((g: any) => String(g?.name || '').trim())
            .filter(Boolean)
            .slice(0, 4)
        : [];

      const rawVideos = Array.isArray(data?.videos?.results) ? data.videos.results : [];
      const validYouTubeVideos = rawVideos.filter(
        (v: any) =>
          v?.site === 'YouTube' &&
          typeof v?.key === 'string' &&
          /^[a-zA-Z0-9_-]{6,20}$/.test(v.key.trim()) &&
          (v?.type === 'Trailer' || v?.type === 'Teaser')
      );
      const videoPriority = (v: any): number => {
        if (v.type === 'Trailer' && v.official) return 0;
        if (v.type === 'Trailer') return 1;
        if (v.type === 'Teaser' && v.official) return 2;
        return 3;
      };
      validYouTubeVideos.sort((a: any, b: any) => videoPriority(a) - videoPriority(b));
      const bestVideo = validYouTubeVideos[0] || null;
      const trailer = bestVideo
        ? {
            key: String(bestVideo.key).trim(),
            name: String(bestVideo.name || 'Trailer'),
            type: String(bestVideo.type || 'Trailer'),
          }
        : null;

      const rawCast = Array.isArray(data?.credits?.cast) ? data.credits.cast : [];
      const cast = rawCast.slice(0, 8).map((c: any) => ({
        id: Number(c.id),
        name: String(c.name || 'Unknown'),
        character: String(c.character || ''),
        profilePath: c.profile_path ? String(c.profile_path) : '',
      }));

      let collectionName: string | null = null;
      let collectionParts: Array<{
        tmdbId: number;
        title: string;
        releaseDate: string;
        posterPath: string;
        isReleased: boolean;
      }> = [];

      if (mediaType === 'movie' && data?.belongs_to_collection?.id) {
        const collectionId = Number(data.belongs_to_collection.id);
        collectionName = data.belongs_to_collection.name
          ? String(data.belongs_to_collection.name)
          : null;
        try {
          const colData = await fetchTmdbJson(`/collection/${collectionId}`);
          const today = new Date().toISOString().slice(0, 10);
          const rawParts = Array.isArray(colData?.parts) ? colData.parts : [];
          const sortedParts = [...rawParts].sort((a: any, b: any) => {
            const da = a.release_date || '9999-99-99';
            const db = b.release_date || '9999-99-99';
            return da.localeCompare(db);
          });
          collectionParts = sortedParts.map((p: any) => {
            const rel = p.release_date ? String(p.release_date) : '';
            return {
              tmdbId: Number(p.id),
              title: String(p.title || 'Untitled'),
              releaseDate: rel,
              posterPath: p.poster_path ? String(p.poster_path) : '',
              isReleased: Boolean(rel && rel <= today),
            };
          });
        } catch {
          // Non-fatal if collection fetch fails
        }
      }

      res.json({
        tmdbId: Number(data.id),
        mediaType,
        title: String(
          mediaType === 'movie' ? data.title || 'Untitled' : data.name || 'Untitled'
        ),
        tagline: data.tagline ? String(data.tagline).trim() : '',
        overview: data.overview ? String(data.overview).trim() : '',
        posterPath: data.poster_path ? String(data.poster_path) : '',
        backdropPath: data.backdrop_path ? String(data.backdrop_path) : '',
        releaseYear: dateStr ? String(dateStr).slice(0, 4) : '',
        runtime,
        voteAverage:
          typeof data.vote_average === 'number' && data.vote_average > 0
            ? Math.round(data.vote_average * 10) / 10
            : null,
        genres,
        trailer,
        cast,
        collectionName,
        collectionParts,
      });
    } catch (error: any) {
      const status = error?.status || 500;
      res.status(status).json({ error: error?.message || 'Failed to fetch rich TMDB details.' });
    }
  });

  // 5. TMDB TV Season Episodes
  app.get('/api/tmdb/tv/:id/season/:seasonNumber', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const seasonRaw = String(req.params.seasonNumber || '');

    if (!/^\d+$/.test(id)) {
      res.status(400).json({ error: 'Invalid TMDB TV ID.' });
      return;
    }
    const seasonNum = Number(seasonRaw);
    if (!/^\d+$/.test(seasonRaw) || seasonNum < 1 || seasonNum > 500) {
      res.status(400).json({ error: 'Invalid season number.' });
      return;
    }

    try {
      const data = await fetchTmdbJson(`/tv/${id}/season/${seasonNum}`);
      const episodes = (Array.isArray(data?.episodes) ? data.episodes : [])
        .map((ep: any) => ({
          episodeNumber: Number(ep.episode_number || 0),
          name: String(ep.name || `Episode ${ep.episode_number || ''}`).trim(),
          runtime: typeof ep.runtime === 'number' && ep.runtime > 0 ? ep.runtime : null,
          airDate: ep.air_date ? String(ep.air_date) : '',
        }))
        .filter((ep: any) => ep.episodeNumber >= 1)
        .sort((a: any, b: any) => a.episodeNumber - b.episodeNumber);

      res.json({
        seasonNumber: Number(data?.season_number || seasonNum),
        name: String(data?.name || `Season ${seasonNum}`),
        airDate: data?.air_date ? String(data.air_date) : '',
        episodes,
      });
    } catch (error: any) {
      const status = error?.status || 500;
      res.status(status).json({ error: error?.message || 'Failed to fetch TMDB season episodes.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                    'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
                  );
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`WatchVault server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
