import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, loginAs, sql } from './helpers.js';

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];
let editor: Agent;
let original: Record<string, object>;

beforeAll(async () => {
  editor = (await loginAs('editor')).agent;
  original = (await editor.get(`${API}/settings`).expect(200)).body;
});
// Pengaturan dipakai bersama tes lain: kembalikan nilai awal.
afterAll(async () => {
  for (const [k, v] of Object.entries(original)) await sql`UPDATE pengaturan SET value = ${sql.json(v as never)} WHERE key = ${k}`;
});

describe('pengaturan (DB)', () => {
  it('terbaca semua kunci; tidak ada endpoint ubah', async () => {
    expect(Object.keys(original).sort()).toEqual(['keputusan', 'keterpaparan', 'prioritas', 'urgensi']);
    const admin = (await loginAs('superadmin')).agent;
    await admin.put(`${API}/settings/urgensi`).send(original.urgensi).expect(404);
  });

  it('aturan urgensi dari DB menentukan peringatan: aturan diubah, peringatan ikut berubah tanpa ubah kode', async () => {
    const f = (await editor.post(`${API}/layers/utilitas-umum/features`).send({ properties: { nama: 'Pustu Uji', jenis: 'Kesehatan', kondisi: 'Baik' }, geometry: { type: 'Point', coordinates: [110.15, -7.85] } }).expect(201)).body;
    const ids = async () => ((await editor.get(`${API}/alerts`).expect(200)).body.items as { id: string }[]).map((i) => i.id);
    expect(await ids()).not.toContain(f.id);
    const u = original.urgensi as { abaikan: string; aturan: { field: string; tinggi: string }[] };
    const baru = { ...u, aturan: u.aturan.map((a) => (a.field === 'kondisi' ? { ...a, tinggi: `${a.tinggi}|^baik$` } : a)) };
    await sql`UPDATE pengaturan SET value = ${sql.json(baru as never)} WHERE key = 'urgensi'`;
    expect(await ids()).toContain(f.id);
  });

  it('baris pengaturan hilang: dibaca -> 500', async () => {
    const [row] = await sql<{ value: object }[]>`DELETE FROM pengaturan WHERE key = 'keterpaparan' RETURNING value`;
    try {
      await editor.get(`${API}/stats/exposure`).expect(500);
    } finally {
      await sql`INSERT INTO pengaturan (key, value) VALUES ('keterpaparan', ${sql.json(row!.value as never)})`;
    }
  });
});
