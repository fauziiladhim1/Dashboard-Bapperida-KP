import { beforeAll, describe, expect, it } from 'vitest';
import { revertProps } from '../src/modules/features.js';
import { API, loginAs, sql } from './helpers.js';

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];
let editor: Agent;
beforeAll(async () => { editor = (await loginAs('editor')).agent; });

const lastLog = async (id: number) =>
  Number((await sql<{ id: string }[]>`SELECT id FROM audit_logs WHERE entity = 'feature' AND action = 'update' AND entity_id = ${String(id)} ORDER BY id DESC LIMIT 1`)[0]!.id);

describe('kembalikan perubahan atribut (urungkan/ulangi)', () => {
  it('revertProps: kunci baru dihapus, kunci yang diubah lagi tidak ditimpa', () => {
    const r = revertProps({ a: 2, b: 'x', c: 9 }, { a: 1, c: 1 }, { a: 2, b: 'x', c: 5 });
    expect(r.next).toEqual({ a: 1, c: 9 });
    expect(r.conflicts).toEqual(['c']);
    expect(r.changed).toBe(2);
  });

  it('urungkan lalu ulangi lewat entri log; entri selain fitur ditolak', async () => {
    const { body } = await editor.post(`${API}/layers/pju/features`).send({ properties: { nama: 'Tes Urungkan', jenis_lampu: 'HPL' }, geometry: { type: 'Point', coordinates: [110.16, -7.86] } }).expect(201);
    await editor.patch(`${API}/features/${body.id}`).send({ properties: { jenis_lampu: 'LED', keterangan: 'uji' } }).expect(200);
    const undo = await editor.post(`${API}/features/revert/${await lastLog(body.id)}`).expect(200);
    expect(undo.body.feature.properties).toMatchObject({ jenis_lampu: 'HPL' });
    expect(undo.body.feature.properties.keterangan).toBeUndefined();
    // Mengembalikan entri "kembalikan" = ulangi.
    const redo = await editor.post(`${API}/features/revert/${await lastLog(body.id)}`).expect(200);
    expect(redo.body.feature.properties).toMatchObject({ jenis_lampu: 'LED', keterangan: 'uji' });
    const [login] = await sql<{ id: string }[]>`SELECT id FROM audit_logs WHERE entity = 'user' LIMIT 1`;
    await editor.post(`${API}/features/revert/${login!.id}`).expect(400);
  });
});

describe('batalkan tambah/hapus fitur dari log', () => {
  it('tambah -> dibatalkan = ke tempat sampah; hapus -> dibatalkan = dipulihkan; massal juga', async () => {
    const make = async (nama: string) => (await editor.post(`${API}/layers/pju/features`).send({ properties: { nama, jenis_lampu: 'LED' }, geometry: { type: 'Point', coordinates: [110.16, -7.86] } }).expect(201)).body.id as number;
    const logOf = async (action: string, id?: number) => Number((await sql<{ id: string }[]>`
      SELECT id FROM audit_logs WHERE entity = 'feature' AND action = ${action} ${id ? sql`AND entity_id = ${String(id)}` : sql``} ORDER BY id DESC LIMIT 1`)[0]!.id);
    const a = await make('Batal Tambah');
    await editor.post(`${API}/features/revert/${await logOf('create', a)}`).expect(200);
    await editor.get(`${API}/features/${a}`).expect(404);
    await editor.post(`${API}/features/revert/${await logOf('create', a)}`).expect(409);
    const b = await make('Batal Hapus');
    await editor.delete(`${API}/features/${b}`).expect(204);
    await editor.post(`${API}/features/revert/${await logOf('delete', b)}`).expect(200);
    await editor.get(`${API}/features/${b}`).expect(200);
    const bd = await editor.post(`${API}/layers/pju/features/bulk-delete`).send({ ids: [Number(b)] });
    expect(bd.body).toEqual({ deleted: 1 });
    expect((await editor.post(`${API}/features/revert/${await logOf('bulk-delete')}`).expect(200)).body.count).toBe(1);
    await editor.get(`${API}/features/${b}`).expect(200);
  });
});
