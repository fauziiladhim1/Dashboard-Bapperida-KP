import { Router } from 'express';
import { z } from 'zod';
import type { Sql } from '../db/client.js';
import { HAZARDS, INARISK_BASE, MAX_AGE_DAYS } from '../db/inarisk.js';
import { HttpError } from '../lib/http.js';

type Fetch = typeof fetch;
const SERVICES = new Set<string>(HAZARDS.map(([, s]) => s));
const service = z.string().refine((s) => SERVICES.has(s), 'Layanan InaRISK tidak dikenal');
const num = z.coerce.number().finite();
const bbox = z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/, 'bbox tidak valid');

/**
 * Ambil dari BNPB lewat salinan di tabel `inarisk_cache`: salinan < MAX_AGE_DAYS dipakai langsung; lebih tua diambil
 * ulang otomatis. BNPB gagal = salinan lama tetap disajikan (header `X-Cache: stale`); tanpa salinan = 502.
 */
export const cachedFetch = async (sql: Sql, key: string, url: string, fetchImpl: Fetch = fetch) => {
  const [row] = await sql<{ body: Buffer; content_type: string; fresh: boolean }[]>`
    SELECT body, content_type, fetched_at > now() - make_interval(days => ${MAX_AGE_DAYS}) AS fresh FROM inarisk_cache WHERE key = ${key}`;
  if (row?.fresh) return { ...row, cache: 'hit' };
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    const contentType = res.headers.get('content-type') ?? 'application/octet-stream';
    await sql`INSERT INTO inarisk_cache (key, body, content_type) VALUES (${key}, ${body}, ${contentType})
      ON CONFLICT (key) DO UPDATE SET body = excluded.body, content_type = excluded.content_type, fetched_at = now()`;
    return { body, content_type: contentType, cache: 'miss' };
  } catch (e) {
    if (row) return { ...row, cache: 'stale' };
    throw new HttpError(502, `InaRISK BNPB tidak dapat dihubungi: ${(e as Error).message}`);
  }
};

/** Proxy InaRISK: tile raster (`/tile?bbox=` EPSG:3857) & nilai indeks satu titik (`/identify?lng=&lat=`). */
export const inariskRouter = (sql: Sql, fetchImpl: Fetch = fetch): Router =>
  Router()
    .get('/:service/tile', async (req, res) => {
      const s = service.parse(req.params.service);
      const b = bbox.parse(req.query.bbox);
      const qs = new URLSearchParams({ bbox: b, bboxSR: '3857', imageSR: '3857', size: '256,256', format: 'png32', transparent: 'true', f: 'image' });
      const r = await cachedFetch(sql, `${s}/tile/${b}`, `${INARISK_BASE}/${s}/ImageServer/exportImage?${qs}`, fetchImpl);
      res.set({ 'Cache-Control': 'private, max-age=86400', 'X-Cache': r.cache }).type(r.content_type).send(r.body);
    })
    .get('/:service/identify', async (req, res) => {
      const s = service.parse(req.params.service);
      // ±1 m (5 desimal): klik berdekatan memakai salinan yang sama, piksel InaRISK ±100 m.
      const lng = num.parse(req.query.lng).toFixed(5), lat = num.parse(req.query.lat).toFixed(5);
      const qs = new URLSearchParams({
        geometry: JSON.stringify({ x: Number(lng), y: Number(lat), spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint',
        returnGeometry: 'false', returnCatalogItems: 'false', f: 'json',
      });
      const r = await cachedFetch(sql, `${s}/identify/${lng},${lat}`, `${INARISK_BASE}/${s}/ImageServer/identify?${qs}`, fetchImpl);
      res.set('X-Cache', r.cache).type('application/json').send(r.body);
    });
