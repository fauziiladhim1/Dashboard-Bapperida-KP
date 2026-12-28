import { useMutation } from '@tanstack/react-query';
import { FIELD_TYPES } from '@/lib/TipeField';
import { Plus, TrashBin } from '@gravity-ui/icons';
import { useState, type FormEvent } from 'react';
import { Button, ComboBox, Input, Label, ListBox } from '@heroui/react';
import { Pick } from '@/components/common/Pilih';
import { TagInput } from '@/components/common/IsianLabel';
import { ColorField } from '@/components/common/IsianWarna';
import { AppModal } from '@/components/common/ModalAplikasi';
import { ErrorAlert } from '@/components/common/PesanGalat';
import { endpoints, type FileInfo } from '@/lib/Api';
import { fmt, slugify } from '@/lib/Format';
import type { Field, Layer } from '@/lib/Tipe';
import { toast, toastError } from '@/lib/Notifikasi';
import { FilePicker } from './DialogUnggah';
import { useT } from '@/lib/Preferensi';

/** Key atribut dari labelnya: huruf kecil, angka, `_`; tidak diawali angka (aturan key di Kelola Field). */
export const keyOf = (label: string) => { const k = slugify(label).replace(/-/g, '_').slice(0, 64); return /^\d/.test(k) ? `f_${k}` : k; };

/** `col` = kolom berkas sumber atribut (Layer Baru dari berkas): nilainya dipetakan ke field hasil baris ini. */
type Row = { label: string; type: Field['type']; options: string[]; col?: string };
const EMPTY: Row = { label: '', type: 'text', options: [] };

/** Baris atribut di form → skema field: baris tanpa label dibuang, opsi hanya untuk tipe Pilihan, key kembar diabaikan. */
export const toFields = (rows: Row[]): Field[] => {
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    const key = keyOf(r.label.trim());
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ key, label: r.label.trim(), type: r.type, ...(r.type === 'select' && { options: r.options }) }];
  });
};

/** Pemetaan field -> kolom berkas untuk baris yang berasal dari berkas (key sama dengan toFields: baris pertama per key). */
export const columnMap = (rows: Row[]): Record<string, string> =>
  Object.fromEntries(toFields(rows).flatMap((f) => {
    const col = rows.find((r) => keyOf(r.label.trim()) === f.key)?.col;
    return col ? [[f.key, col]] : [];
  }));

const COLORS = ['#DE533C', '#D97706', '#16A34A', '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#475569'];

export function LayerDialog({ onClose, onSaved, used = [], categories = [] }: { onClose: () => void; onSaved: (l: Layer) => void;
  /** Warna dasar layer yang sudah ada: tidak ditawarkan lagi agar simbol tiap layer di peta tidak kembar. */
  used?: string[];
  /** Kategori layer yang sudah ada: dipilih dari dropdown, atau ketik kategori baru. */
  categories?: string[] }) {
  const t = useT();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(t('layer.defaultCategory'));
  const [rows, setRows] = useState<Row[]>([]);
  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const typeItems = FIELD_TYPES.map((ft) => ({ id: ft, name: t(`fld.type.${ft}`) }));
  const catItems = [...new Set([t('layer.defaultCategory'), ...categories])].sort().map((c) => ({ id: c, name: c }));
  const taken = new Set(used.map((c) => c.toUpperCase()));
  const free = COLORS.filter((c) => !taken.has(c.toUpperCase()));
  // ponytail: 8 warna; semua terpakai = tampilkan semuanya lagi, tambah palet bila layer buatan sendiri > 8.
  const palette = free.length ? free : COLORS;
  const [color, setColor] = useState(palette[0]!);
  // Layer baru selalu dari berkas: tipe geometri & atribut diambil dari berkas, fiturnya disimpan setelah layer dibuat.
  const [file, setFile] = useState<File | null>(null);
  const inspect = useMutation({
    mutationFn: endpoints.inspectFile,
    onSuccess: (info) => {
      setRows(info.columns.map((col) => ({ label: col, type: info.types[col] === 'number' ? 'number' : 'text', options: [], col })));
    },
  });
  const info = file ? inspect.data : undefined;
  const pickFile = (f?: File) => {
    setFile(f ?? null);
    inspect.reset();
    setRows([]);
    if (f) inspect.mutate(f);
  };
  const save = useMutation({
    mutationFn: async ({ f, info }: { f: FormData; info: FileInfo }) => {
      const year = f.get('year') ? Number(f.get('year')) : null;
      const layer = await endpoints.createLayer({
        slug: slugify(name),
        name,
        category: category.trim() || t('layer.defaultCategory'),
        year,
        geomType: info.geomType,
        style: { color },
        fields: toFields(rows),
        sumber: String(f.get('sumber')).trim() || null, // input selalu ada di form
      });
      // Berkas sudah lolos pemeriksaan; bila simpan fitur tetap gagal, layer (kosong) dipertahankan dan bisa diisi ulang lewat Unggah Data.
      try {
        const r = await endpoints.uploadShp(layer.slug, file!, 'append', false, year ?? undefined, columnMap(rows));
        return { layer, count: r.count, failed: undefined };
      } catch (e) {
        return { layer, count: 0, failed: (e as Error).message };
      }
    },
    // Satu toast saja (Swal menampilkan satu toast): galat simpan fitur menggantikan pesan "layer dibuat".
    onSuccess: ({ layer, count, failed }) => {
      if (failed) toastError(t('layer.uploadFailed', { msg: failed }));
      // Berkas wajib & sudah lolos pemeriksaan: tanpa galat, jumlah fitur tersimpan selalu >= 1.
      else toast(t('layer.createdWith', { name: layer.name, n: fmt(count) }));
      onSaved(layer);
      onClose();
    },
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Tombol simpan terkunci sampai berkas terbaca; Enter di isian tidak boleh membuat layer tanpa data.
    if (info) save.mutate({ f: new FormData(e.currentTarget), info });
  };

  return (
    <AppModal size="lg" title={t('data.newLayer')} description={t('layer.desc')} onClose={onClose}
      footer={<>
        {save.error && <div className="mr-auto min-w-0"><ErrorAlert message={save.error.message} /></div>}
        <Button variant="tertiary" onPress={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" form="layer-form" isDisabled={!info || save.isPending}>
          {save.isPending ? t('common.saving') : info ? t('layer.createWith', { n: fmt(info.count) }) : t('layer.create')}
        </Button>
      </>}>
      <form id="layer-form" onSubmit={submit} className="flex flex-col gap-6">
        {/* 1. Berkas (wajib): menentukan tipe geometri, atribut, dan fitur yang disimpan. */}
        <section aria-labelledby="layer-file" className="flex flex-col gap-3">
          <h3 id="layer-file" className="section-title">{t('layer.fileSection')}</h3>
          <FilePicker file={file} onPick={pickFile} />
          {inspect.isPending && <p className="text-xs text-muted">{t('layer.reading')}</p>}
          {file && inspect.error && <ErrorAlert message={inspect.error.message} />}
          {info && (
            <>
              <dl aria-label={t('layer.fileSummary')} className="grid grid-cols-3 divide-x divide-separator rounded-xl border border-separator">
                <Fact label={t('layer.factFeatures')} value={fmt(info.count)} />
                <Fact label={t('layer.factGeom')} value={t(`geom.${info.geomType}`)} />
                <Fact label={t('layer.factCols')} value={fmt(info.columns.length)} />
              </dl>
              {info.skipped > 0 && <p className="text-xs text-warning">{t('layer.fileSkipped', { n: fmt(info.skipped) })}</p>}
            </>
          )}
        </section>

        {/* 2. Identitas layer. */}
        <section aria-labelledby="layer-identity" className="flex flex-col gap-3 border-t border-separator pt-5">
          <h3 id="layer-identity" className="section-title">{t('layer.identity')}</h3>
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">{t('layer.name')}</Label>
            <Input id="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
            {name && <p className="text-xs text-muted">{t('layer.slug', { slug: slugify(name) })}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {/* Kategori: dropdown kategori yang sudah ada (layer dikelompokkan per kategori), tetap bisa diketik baru. */}
            <ComboBox allowsCustomValue inputValue={category} onInputChange={setCategory} menuTrigger="focus" defaultFilter={() => true}
              onSelectionChange={(k) => k !== null && setCategory(String(k))} className="flex flex-col gap-2">
              <Label>{t('layer.category')}</Label>
              <ComboBox.InputGroup>
                <Input required />
                <ComboBox.Trigger />
              </ComboBox.InputGroup>
              <ComboBox.Popover>
                <ListBox items={catItems}>
                  {(it: { id: string; name: string }) => <ListBox.Item id={it.id} textValue={it.name}>{it.name}<ListBox.ItemIndicator /></ListBox.Item>}
                </ListBox>
              </ComboBox.Popover>
            </ComboBox>
            <div className="flex flex-col gap-2">
              <Label htmlFor="year">{t('layer.year')}</Label>
              <Input id="year" name="year" type="number" min={1900} max={new Date().getFullYear() + 1} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sumber">{t('layer.source')}</Label>
            <Input id="sumber" name="sumber" maxLength={200} placeholder={t('layer.sourceHint')} />
          </div>
          {/* Warna dasar: swatch yang belum dipakai layer lain, atau warna bebas (Hex/RGB/HSL/OKLCH). */}
          <ColorField id="layer-color" label={t('layer.color')} value={color} onChange={setColor} swatches={palette} />
        </section>

        {/* 3. Atribut dari kolom berkas: label/tipe bisa diganti, kolom yang tak perlu dibuang; Pilihan = opsi chip. */}
        {info && (
          <fieldset className="flex flex-col gap-2 border-t border-separator pt-5">
            <legend className="sr-only">{t('layer.fields')}</legend>
            <div aria-hidden>
              <p className="section-title">{t('layer.fields')}</p>
              <p className="text-xs text-muted">{t('layer.fieldsHint')}</p>
            </div>
            {rows.map((r, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-control border border-separator p-2">
                <div className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-center gap-2">
                  <Input aria-label={`${t('fld.label')} ${i + 1}`} placeholder={t('fld.label')} maxLength={80} value={r.label} className="w-full min-w-0"
                    onChange={(e) => patch(i, { label: e.target.value })} />
                  <Pick hideLabel tall label={`${t('fld.type')} ${i + 1}`} value={r.type} items={typeItems} className="min-w-0"
                    onChange={(v) => patch(i, { type: v as Field['type'] })} />
                  <Button isIconOnly variant="tertiary" size="sm" aria-label={t('layer.removeAttr', { n: i + 1 })} onPress={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                    <TrashBin className="size-4" />
                  </Button>
                </div>
                {r.col && r.col !== r.label && <p className="px-1 text-xs text-muted">{t('layer.fromColumn', { col: r.col })}</p>}
                {r.type === 'select' && <TagInput label={`${t('fld.options')} ${i + 1}`} value={r.options} placeholder={t('fld.optionsHint')} onChange={(options) => patch(i, { options })} />}
              </div>
            ))}
            <div><Button variant="secondary" size="sm" onPress={() => setRows((rs) => [...rs, EMPTY])}><Plus className="size-4" /> {t('fld.add')}</Button></div>
          </fieldset>
        )}
      </form>
    </AppModal>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col gap-0.5 px-3 py-2">
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="text-sm font-medium text-heading tabular-nums">{value}</dd>
  </div>
);
