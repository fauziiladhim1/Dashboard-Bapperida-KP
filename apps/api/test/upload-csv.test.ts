import { beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../src/modules/upload.js';
import { API, loginAs, makeApp } from './helpers.js';

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];
let editor: Agent;
beforeAll(async () => { editor = (await loginAs('editor', makeApp({ upload: 100 }))).agent; });
const up = (csv: string, q = '?dryRun=true') => editor.post(`${API}/layers/pju/upload${q}`).attach('file', Buffer.from(csv), 'pju.csv');

describe('unggah CSV', () => {
  it('parseCsv: kutip, "" di dalam kutip, CRLF, BOM, pemisah ; (Excel Indonesia)', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('nama;lat;lon\nA;-7,85;110,15\n\n')).toEqual([['nama', 'lat', 'lon'], ['A', '-7,85', '110,15']]);
  });

  it('lat/lon (desimal koma) dan WKT ekspor aplikasi; baris tanpa geometri dilewati; lalu ditambahkan', async () => {
    const latlon = await up('nama;daya_watt;lat;lon\nPJU-A;60;-7,85;110,15\nPJU-B;90;;\n').expect(200);
    expect(latlon.body).toMatchObject({ count: 1, skipped: 1 });
    expect(latlon.body.sample.features[0].geometry.coordinates).toEqual([110.15, -7.85]);
    const csv = 'id,nama,daya_watt,tahun_data,diperbarui,geometry_wkt\n1,PJU-W,60,2026,2026-11-30,POINT(110.16 -7.86)\n';
    const before = (await editor.get(`${API}/layers/pju/features`)).body.total;
    expect((await up(csv, '?mode=append').expect(201)).body).toMatchObject({ count: 1, columns: expect.not.arrayContaining(['id', 'geometry_wkt']) });
    expect((await editor.get(`${API}/layers/pju/features`)).body.total).toBe(before + 1);
  });

  it('tanpa kolom geometri atau WKT rusak = 400', async () => {
    expect((await up('nama\nA\n').expect(400)).body.error).toMatch(/geometry_wkt/);
    expect((await up('nama,wkt\nA,POINT(oops)\n').expect(400)).body.error).toMatch(/WKT/);
  });
});
