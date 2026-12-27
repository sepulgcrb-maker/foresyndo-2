import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// Ensure data directory exists
const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.warn('Could not create data directory:', err);
  }
}

const SUPABASE_CONFIG_PATH = path.join(process.cwd(), '.supabase_config.json');
const PROJECT_SNAPSHOT_PATH = path.join(DATA_DIR, 'project_snapshot.json');

// Load stored Supabase configuration if not in environment
try {
  if (fs.existsSync(SUPABASE_CONFIG_PATH)) {
    const raw = fs.readFileSync(SUPABASE_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed.url) {
      if (!process.env.SUPABASE_URL) process.env.SUPABASE_URL = parsed.url;
      if (!process.env.VITE_SUPABASE_URL) process.env.VITE_SUPABASE_URL = parsed.url;
    }
    if (parsed.anonKey) {
      if (!process.env.SUPABASE_ANON_KEY) process.env.SUPABASE_ANON_KEY = parsed.anonKey;
      if (!process.env.VITE_SUPABASE_ANON_KEY) process.env.VITE_SUPABASE_ANON_KEY = parsed.anonKey;
    }
    if (parsed.serviceRoleKey && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = parsed.serviceRoleKey;
    }
  }
} catch (err) {
  console.warn('Error reading stored Supabase config:', err);
}

function cleanUrl(raw?: string): string {
  if (!raw) return '';
  let url = raw.trim();
  url = url.replace(/\/+$/, '');
  url = url.replace(/\/rest\/v1\/?$/, '');
  url = url.replace(/\/auth\/v1\/?$/, '');
  url = url.replace(/\/+$/, '');
  return url;
}

if (process.env.SUPABASE_URL) {
  process.env.SUPABASE_URL = cleanUrl(process.env.SUPABASE_URL);
}
if (process.env.VITE_SUPABASE_URL) {
  process.env.VITE_SUPABASE_URL = cleanUrl(process.env.VITE_SUPABASE_URL);
}
if (process.env.SUPABASE_URL && !process.env.VITE_SUPABASE_URL) {
  process.env.VITE_SUPABASE_URL = process.env.SUPABASE_URL;
}
if (process.env.VITE_SUPABASE_URL && !process.env.SUPABASE_URL) {
  process.env.SUPABASE_URL = process.env.VITE_SUPABASE_URL;
}
if (process.env.SUPABASE_ANON_KEY && !process.env.VITE_SUPABASE_ANON_KEY) {
  process.env.VITE_SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
}
if (process.env.VITE_SUPABASE_ANON_KEY && !process.env.SUPABASE_ANON_KEY) {
  process.env.SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Real-Time Weather API Route (Open-Meteo live telemetry with 5-minute cache)
  const weatherCacheMap = new Map<string, { rawOpenMeteo: any; timestamp: number }>();
  const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache

  app.get('/api/weather', async (req, res) => {
    const rawLat = parseFloat(String(req.query.lat ?? '-6.6575'));
    const rawLon = parseFloat(String(req.query.lon ?? '108.2256'));
    const lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : -6.6575;
    const lon = Number.isFinite(rawLon) && rawLon >= -180 && rawLon <= 180 ? rawLon : 108.2256;
    const locationLabel = String(req.query.location || 'Jatitujuh, Majalengka');
    const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const force = req.query.force === 'true';

    const cachedEntry = weatherCacheMap.get(cacheKey);
    const now = Date.now();
    if (cachedEntry && now - cachedEntry.timestamp < CACHE_TTL_MS && !force) {
      return res.json({
        success: true,
        cached: true,
        location: locationLabel,
        data: { rawOpenMeteo: cachedEntry.rawOpenMeteo },
        sources: [{ title: 'Open-Meteo Weather API', uri: 'https://open-meteo.com' }],
      });
    }

    try {
      const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lon.toFixed(4),
        current: [
          'temperature_2m',
          'relative_humidity_2m',
          'apparent_temperature',
          'is_day',
          'precipitation',
          'rain',
          'weather_code',
          'cloud_cover',
          'surface_pressure',
          'wind_speed_10m',
          'wind_direction_10m',
          'wind_gusts_10m',
        ].join(','),
        hourly: [
          'temperature_2m',
          'precipitation_probability',
          'precipitation',
          'weather_code',
          'wind_speed_10m',
          'uv_index',
        ].join(','),
        daily: [
          'weather_code',
          'temperature_2m_max',
          'temperature_2m_min',
          'precipitation_probability_max',
          'precipitation_sum',
          'wind_speed_10m_max',
          'uv_index_max',
          'sunrise',
          'sunset',
        ].join(','),
        timezone: 'Asia/Jakarta',
        forecast_days: '7',
      });

      const upstream = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
      if (!upstream.ok) {
        throw new Error(`Open-Meteo HTTP ${upstream.status}`);
      }
      const rawOpenMeteo = await upstream.json();
      weatherCacheMap.set(cacheKey, { rawOpenMeteo, timestamp: Date.now() });

      return res.json({
        success: true,
        cached: false,
        location: locationLabel,
        data: { rawOpenMeteo },
        sources: [{ title: 'Open-Meteo Weather API', uri: 'https://open-meteo.com' }],
      });
    } catch (error: any) {
      if (cachedEntry) {
        return res.json({
          success: true,
          cached: true,
          stale: true,
          location: locationLabel,
          data: { rawOpenMeteo: cachedEntry.rawOpenMeteo },
          sources: [{ title: 'Open-Meteo Weather API (cache)', uri: 'https://open-meteo.com' }],
        });
      }
      return res.status(502).json({
        success: false,
        error: 'Gagal mengambil data cuaca real-time saat ini.',
      });
    }
  });

  // Supabase Server Status & Verification API Route
  app.get('/api/supabase/status', async (req, res) => {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
    const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

    const configured = Boolean(supabaseUrl && (supabaseAnonKey || hasServiceRoleKey));

    let liveStatus = 'not_configured';
    let latencyMs = 0;
    let errorDetail = null;

    if (configured) {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        const keyToUse = process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey;
        const startTime = Date.now();
        const client = createClient(supabaseUrl, keyToUse, {
          auth: { persistSession: false },
        });

        const { error } = await client.from('project_snapshots').select('id').limit(1);
        latencyMs = Date.now() - startTime;

        if (error) {
          if (error.code === '42P01' || error.message.includes('relation')) {
            liveStatus = 'connected_schema_needed';
          } else {
            liveStatus = 'error';
            errorDetail = error.message;
          }
        } else {
          liveStatus = 'ready';
        }
      } catch (err: any) {
        liveStatus = 'unreachable';
        errorDetail = err.message;
      }
    }

    res.json({
      configured,
      url: supabaseUrl ? supabaseUrl.replace(/^(https?:\/\/)([^.]+)(.*)$/, '$1$2$3') : null,
      liveStatus,
      latencyMs,
      hasServiceRoleKey,
      error: errorDetail,
      envSupported: true,
    });
  });

  function sanitizeSupabaseUrl(rawUrl: string): string {
    if (!rawUrl) return '';
    let url = rawUrl.trim();
    url = url.replace(/\/+$/, '');
    url = url.replace(/\/rest\/v1\/?$/, '');
    url = url.replace(/\/auth\/v1\/?$/, '');
    url = url.replace(/\/+$/, '');
    return url;
  }

  // Supabase Config Retrieval API (Allows all browsers to get the shared Supabase connection)
  app.get('/api/supabase/config', (req, res) => {
    const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const url = sanitizeSupabaseUrl(rawUrl);
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    res.type('application/json').json({
      url,
      anonKey,
      isConfigured: Boolean(url && anonKey),
    });
  });

  // Supabase Config Save API (Persists Supabase credentials on the server for all browsers)
  app.post('/api/supabase/config', (req, res) => {
    const { url, anonKey, serviceRoleKey } = req.body || {};
    const cleanUrl = sanitizeSupabaseUrl(typeof url === 'string' ? url : '');
    const cleanAnonKey = typeof anonKey === 'string' ? anonKey.trim() : '';
    const cleanServiceKey = typeof serviceRoleKey === 'string' ? serviceRoleKey.trim() : '';

    if (cleanUrl) {
      process.env.SUPABASE_URL = cleanUrl;
    } else {
      delete process.env.SUPABASE_URL;
    }
    if (cleanAnonKey) {
      process.env.SUPABASE_ANON_KEY = cleanAnonKey;
    } else {
      delete process.env.SUPABASE_ANON_KEY;
    }
    if (cleanServiceKey) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = cleanServiceKey;
    }

    try {
      fs.writeFileSync(
        SUPABASE_CONFIG_PATH,
        JSON.stringify(
          {
            url: cleanUrl,
            anonKey: cleanAnonKey,
            serviceRoleKey: cleanServiceKey,
            savedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        'utf-8'
      );
    } catch (err) {
      console.error('Failed to save Supabase config to disk:', err);
    }

    res.type('application/json').json({
      success: true,
      message: 'Konfigurasi Supabase berhasil disimpan di server untuk semua browser!',
      url: cleanUrl,
      isConfigured: Boolean(cleanUrl && cleanAnonKey),
    });
  });

  // Central Project Snapshot Retrieval API (Cloud first, server resilient fallback)
  app.get('/api/project/snapshot', async (req, res) => {
    const rawSupabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const supabaseUrl = sanitizeSupabaseUrl(rawSupabaseUrl);
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const keyToUse = (process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey).trim();

    // 1. Try fetching from Supabase Cloud if configured
    if (supabaseUrl && keyToUse) {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        const client = createClient(supabaseUrl, keyToUse, {
          auth: { persistSession: false },
        });
        const { data, error } = await client
          .from('project_snapshots')
          .select('data, updated_at, synced_by')
          .eq('id', 'FORESYNDO-PROJECT-2')
          .single();

        if (!error && data && data.data) {
          return res.type('application/json').json({
            success: true,
            source: 'supabase',
            data: data.data,
            updatedAt: data.updated_at,
            syncedBy: data.synced_by,
          });
        }
      } catch (err) {
        console.warn('Server Supabase fetch notice:', err);
      }
    }

    // 2. Fallback to server local snapshot file
    try {
      if (fs.existsSync(PROJECT_SNAPSHOT_PATH)) {
        const raw = fs.readFileSync(PROJECT_SNAPSHOT_PATH, 'utf-8');
        const parsed = JSON.parse(raw);
        return res.type('application/json').json({
          success: true,
          source: 'server_disk',
          data: parsed.data || parsed,
          updatedAt: parsed.updatedAt || parsed.syncedAt,
          syncedBy: parsed.syncedBy || 'Server Backup',
        });
      }
    } catch (err) {
      console.warn('Server disk snapshot read error:', err);
    }

    res.type('application/json').json({
      success: false,
      message: 'Belum ada snapshot proyek yang tersimpan di cloud atau server.',
    });
  });

  // Central Project Snapshot Save API (Saves to server disk and upserts to Supabase Cloud)
  app.post('/api/project/snapshot', async (req, res) => {
    const payload = req.body?.payload || req.body;
    if (!payload) {
      return res.status(400).type('application/json').json({ success: false, message: 'Payload data kosong.' });
    }

    const timestamp = new Date().toISOString();
    let supabaseSynced = false;
    let supabaseError = null;

    // 1. Always write to server persistent disk
    try {
      fs.writeFileSync(
        PROJECT_SNAPSHOT_PATH,
        JSON.stringify(
          {
            data: payload,
            updatedAt: timestamp,
            syncedBy: payload.syncedBy || 'Browser Sync',
          },
          null,
          2
        ),
        'utf-8'
      );
    } catch (err) {
      console.warn('Failed to write project snapshot to disk:', err);
    }

    // 2. Upsert to Supabase if configured
    const rawSupabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const supabaseUrl = sanitizeSupabaseUrl(rawSupabaseUrl);
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const keyToUse = (process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey).trim();

    if (supabaseUrl && keyToUse) {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        const client = createClient(supabaseUrl, keyToUse, {
          auth: { persistSession: false },
        });

        const { error } = await client.from('project_snapshots').upsert({
          id: payload.projectId || 'FORESYNDO-PROJECT-2',
          project_id: payload.projectId || 'FORESYNDO-PROJECT-2',
          data: payload,
          synced_by: payload.syncedBy || 'Browser Sync',
          updated_at: timestamp,
        });

        if (!error) {
          supabaseSynced = true;
        } else {
          supabaseError = error.message;
        }
      } catch (err: any) {
        supabaseError = err.message;
      }
    }

    res.type('application/json').json({
      success: true,
      message: supabaseSynced
        ? 'Data berhasil disimpan ke Supabase Cloud & Server!'
        : 'Data tersimpan di server (Supabase belum terhubung atau skema belum siap).',
      supabaseSynced,
      supabaseError,
      updatedAt: timestamp,
    });
  });

  // Explicit API 404 handler: prevents any unmatched /api/* requests from falling through to the SPA index.html
  app.all('/api/*', (req, res) => {
    res.status(404).type('application/json').json({
      success: false,
      error: 'Not Found',
      message: `API endpoint ${req.method} ${req.originalUrl} tidak ditemukan pada API server.`,
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
