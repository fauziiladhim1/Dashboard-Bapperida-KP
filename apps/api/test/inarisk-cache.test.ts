import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { cachedFetch, inariskRouter } from '../src/modules/inarisk.js';
import { loginAs, sql } from './helpers.js';

describe('salinan InaRISK di database', () => {
  it('miss -> simpan; hit tanpa jaringan; basi -> ambil ulang; BNPB mati -> salinan lama; tanpa salinan -> 502', async () => {
    const key = `uji/${Date.now()}`;
    const ok = vi.fn(async () => new Response('png-1', { headers: { 'content-type': 'image/png' } }));
    const r1 = await cachedFetch(sql, key, 'http://bnpb/x', ok as never);
    expect([r1.cache, String(r1.body), r1.content_type]).toEqual(['miss', 'png-1', 'image/png']);
    const r2 = await cachedFetch(sql, key, 'http://bnpb/x', ok as never);
    expect([r2.cache, ok.mock.calls.length]).toEqual(['hit', 1]);

    await sql`UPDATE inarisk_cache SET fetched_at = now() - interval '31 days' WHERE key = ${key}`;
    const down = vi.fn(async () => new Response('', { status: 503 }));
    const r3 = await cachedFetch(sql, key, 'http://bnpb/x', down as never);
    expect([r3.cache, String(r3.body)]).toEqual(['stale', 'png-1']);
    const r4 = await cachedFetch(sql, key, 'http://bnpb/x', (async () => new Response('png-2')) as never);
    expect([r4.cache, String(r4.body)]).toEqual(['miss', 'png-2']);

    await expect(cachedFetch(sql, `${key}/kosong`, 'http://bnpb/x', down as never)).rejects.toMatchObject({ status: 502 });
    await sql`DELETE FROM inarisk_cache WHERE key LIKE ${`${key}%`}`;
  });

  it('proxy hanya untuk layanan InaRISK yang dikenal & parameter valid (bukan proxy terbuka)', async () => {
    const { agent } = await loginAs('viewer');
    await agent.get('/api/v1/tiles/inarisk/evil.com/tile?bbox=1,2,3,4').expect(400);
    await agent.get('/api/v1/tiles/inarisk/layer_bahaya_banjir/tile?bbox=1,2,3').expect(400);
    await agent.get('/api/v1/tiles/inarisk/layer_bahaya_banjir/identify?lng=abc&lat=1').expect(400);
  });

  it('tile & identify disajikan dari BNPB lalu dari salinan; kunci identify dibulatkan ±1 m', async () => {
    const urls: string[] = [];
    const fake = (async (url: string) => {
      urls.push(url);
      return url.includes('identify') ? new Response('{"value":"0.7"}', { headers: { 'content-type': 'application/json' } }) : new Response(new Uint8Array([1, 2]));
    }) as never;
    const app = express().use(inariskRouter(sql, fake));
    const bbox = `${Date.now()},-1,2,3`;
    const t1 = await request(app).get(`/layer_bahaya_banjir/tile?bbox=${bbox}`).expect(200);
    expect([t1.headers['x-cache'], t1.headers['content-type']]).toEqual(['miss', 'application/octet-stream']);
    expect((await request(app).get(`/layer_bahaya_banjir/tile?bbox=${bbox}`)).headers['x-cache']).toBe('hit');
    expect(urls[0]).toMatch(/\/layer_bahaya_banjir\/ImageServer\/exportImage\?bbox=.*&size=256%2C256/);
    const i1 = await request(app).get('/layer_bahaya_banjir/identify?lng=110.1234561&lat=-7.8').expect(200);
    expect([i1.body, i1.headers['x-cache']]).toEqual([{ value: '0.7' }, 'miss']);
    expect((await request(app).get('/layer_bahaya_banjir/identify?lng=110.1234559&lat=-7.8')).headers['x-cache']).toBe('hit');
    await sql`DELETE FROM inarisk_cache WHERE key LIKE ${`layer_bahaya_banjir/tile/${bbox}`} OR key = 'layer_bahaya_banjir/identify/110.12346,-7.80000'`;
  });
});
