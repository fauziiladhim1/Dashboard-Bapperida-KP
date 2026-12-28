import { useMutation } from '@tanstack/react-query';
import { validRaw } from '@/lib/TipeField';
import { ArrowRotateLeft, ArrowUpFromSquare, Check, ChevronDown, FileCode, FileZipper, LayoutCells, Plus } from '@gravity-ui/icons';
import { bundleUpload, SHP_PARTS } from '@/lib/Zip';
import { Alert, Button, buttonVariants, Card, Label, ListBox, NumberField, Select } from '@heroui/react';
import { useEffect, useId, useState } from 'react';
import { Map, MapGeoJSON, useMap } from '@/components/ui/PetaDasar';
import { endpoints, type UploadSummary } from '@/lib/Api';
import { fmt } from '@/lib/Format';
import { activeFields, KULON_PROGO_CENTER } from '@/lib/GayaLayer';
import type { Layer } from '@/lib/Tipe';
import { AppModal } from '@/components/common/ModalAplikasi';
import { ErrorAlert } from '@/components/common/PesanGalat';
import { cn } from '@/lib/Utilitas';
import { success } from '@/lib/Notifikasi';
import { useT } from '@/lib/Preferensi';

type Props = { layer: Layer; onClose: () => void; onSaved: () => unknown };

/** Field yang server isi dari geometri bila kosong (sama dengan DERIVED di API). */
export const DERIVED = new Set(['kecamatan', 'kalurahan', 'kapanewon', 'panjang_km', 'luas_ha']);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Tebakan awal pemetaan: kolom berkas yang namanya sama dengan kunci atau label field (abaikan huruf besar & tanda baca). */
export const suggestMap = (fields: Layer['fields'], columns: string[]): Record<string, string> =>
  Object.fromEntries(fields.flatMap((f) => {
    const col = columns.find((c) => norm(c) === norm(f.key) || norm(c) === norm(f.label));
    return col ? [[f.key, col]] : [];
  }));

const NONE = '__none__';

/**
 * Nilai contoh yang akan ditolak server per field terpetakan: angka yang bukan angka, pilihan di luar opsi. Dihitung dari
 * contoh dry run (maks 300 fitur), jadi tombol simpan dikunci sebelum server menolak seluruh unggahan.
 */
export const mapIssues = (fields: Layer['fields'], map: Record<string, string>, sample?: GeoJSON.FeatureCollection) =>
  Object.fromEntries(fields.flatMap((f) => {
    const col = map[f.key];
    if (!col || f.type === 'text') return [];
    const bad = (sample?.features ?? []).map((x) => x.properties?.[col]).filter((v) => v !== null && v !== undefined && v !== ''
      && !validRaw(f, v)).length;
    return bad ? [[f.key, bad]] : [];
  })) as Record<string, number>;

/** Alur tiga langkah: pilih, periksa (dry run + pratinjau peta), lalu simpan. */
export function UploadDialog({ layer, onClose, onSaved }: Props) {
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  // Tahun keadaan data untuk semua fitur di berkas (kolom tahun_data); default tahun berjalan.
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [summary, setSummary] = useState<UploadSummary | null>(null);
  const [map, setMap] = useState<Record<string, string>>({});
  const pick = (f?: File) => {
    setFile(f ?? null);
    setSummary(null);
  };

  const check = useMutation({
    mutationFn: (f: File) => endpoints.uploadShp(layer.slug, f, mode, true),
    onSuccess: (s) => { setSummary(s); setMap(suggestMap(activeFields(layer), s.columns)); },
  });
  const commit = useMutation({
    mutationFn: (f: File) => endpoints.uploadShp(layer.slug, f, mode, false, tahun, map),
    onSuccess: async (r) => {
      await onSaved();
      onClose();
      void success(t('up.doneTitle'), t('up.doneText', { n: fmt(r.count), name: layer.name }), t('common.ok'));
    },
  });
  const error = check.error ?? commit.error;

  return (
    <AppModal size="lg" dismissable={false} title={t('up.title')} description={t('up.desc', { name: layer.name })} onClose={onClose}
      footer={<>
        <Button variant="tertiary" onPress={onClose}>{t('common.cancel')}</Button>
        {summary ? (
          <Button isDisabled={commit.isPending || Object.keys(mapIssues(activeFields(layer), map, summary.sample)).length > 0} onPress={() => commit.mutate(file!)}>{commit.isPending ? t('common.saving') : t('up.save', { n: fmt(summary.count) })}</Button>
        ) : (
          <Button isDisabled={!file || check.isPending} onPress={() => check.mutate(file!)}>{check.isPending ? t('up.checking') : t('up.check')}</Button>
        )}
      </>}>

        <Stepper step={summary ? 2 : file ? 1 : 0} labels={[t('up.step1'), t('up.step2'), t('up.step3')]} label={t('up.steps')} />

        {/* Tiga bagian berjudul sama (Berkas, Pengaturan simpan, Hasil pemeriksaan): urutan baca mengikuti langkah di atas. */}
        <section aria-labelledby="upload-file" className="flex flex-col gap-3">
        <h3 id="upload-file" className="section-title">{t('up.fileSection')}</h3>
        <FilePicker file={file} onPick={pick} />
        </section>

        {/* Pengaturan simpan ringkas: mode (dua pilihan sebaris) dan Tahun Data dalam satu baris, akibat mode di bawahnya. */}
        <section aria-labelledby="upload-settings" className="flex flex-col gap-2">
        <h3 id="upload-settings" className="section-title">{t('up.settings')}</h3>
        <div className="flex flex-wrap items-end gap-3">
          <fieldset className="flex min-w-0 flex-1 flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium text-heading">{t('up.mode')}</legend>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-default p-1">
              {MODES.map(({ value, label, Icon, tone }) => (
                <label key={value} className={cn('flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md text-sm text-muted transition-colors focus-within:ring-2 focus-within:ring-focus hover:text-heading',
                  'has-checked:bg-surface has-checked:font-medium has-checked:shadow-sm', tone === 'danger' ? 'has-checked:text-danger' : 'has-checked:text-heading')}>
                  <input type="radio" name="upload-mode" value={value} checked={mode === value} aria-label={t(label)} className="sr-only"
                    onChange={() => { setMode(value); setSummary(null); }} />
                  <Icon className="size-3.5 shrink-0" aria-hidden />{t(label)}
                </label>
              ))}
            </div>
          </fieldset>
          <NumberField isRequired minValue={1900} maxValue={new Date().getFullYear() + 1} value={tahun} onChange={(v) => Number.isFinite(v) && setTahun(v)}
            formatOptions={{ useGrouping: false }} className="flex w-28 shrink-0 flex-col gap-1.5">
            <Label htmlFor="upload-tahun">{t('data.tahunData')}</Label>
            <NumberField.Group className="h-10"><NumberField.Input id="upload-tahun" /></NumberField.Group>
          </NumberField>
        </div>
        <p className={cn('text-xs', mode === 'replace' ? 'text-danger' : 'text-muted')}>
          {t(mode === 'append' ? 'up.appendHint' : 'up.replaceHint', { n: fmt(layer.featureCount) })} {t('up.yearHint')}
        </p>
        </section>

        {summary && (
          <section aria-labelledby="upload-result" className="flex flex-col gap-3">
            <h3 id="upload-result" className="section-title">{t('up.result')}</h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label={t('up.valid')} value={fmt(summary.count)} />
              <Stat label={t('up.noGeom')} value={fmt(summary.skipped)} />
              <Stat label={t('up.columns')} value={fmt(summary.columns.length)} />
            </div>
            {(!summary.hasPrj || mode === 'replace') && (
              <Alert status="warning">
                <Alert.Indicator />
                <Alert.Content>
                  <ul className="flex flex-col gap-1 text-xs">
                    {!summary.hasPrj && <li>{t('up.noPrj')}</li>}
                    {mode === 'replace' && <li>{t('up.replaceWarn', { n: fmt(layer.featureCount) })}</li>}
                  </ul>
                </Alert.Content>
              </Alert>
            )}
            <ColumnMap fields={activeFields(layer)} columns={summary.columns} sample={summary.sample} value={map} onChange={setMap} />
            {/* Kolom wajib tanpa pasangan: fitur tetap tersimpan, tapi isiannya kosong sampai dilengkapi di tabel Data. */}
            {activeFields(layer).some((f) => f.required && !map[f.key] && !DERIVED.has(f.key)) && (
              <p className="text-xs text-warning">{t('up.requiredEmpty', { cols: activeFields(layer).filter((f) => f.required && !map[f.key] && !DERIVED.has(f.key)).map((f) => f.label).join(', ') })}</p>
            )}
            {summary.sample && (
              <div className="h-60 overflow-hidden rounded-xl">
                <Map center={KULON_PROGO_CENTER} zoom={9.5}>
                  {layer.geomType === 'Point'
                    ? <SamplePoints data={summary.sample} color={layer.style.color} />
                    : <MapGeoJSON data={summary.sample} fillPaint={{ 'fill-color': layer.style.color, 'fill-opacity': 0.4 }} linePaint={{ 'line-color': layer.style.color, 'line-width': 2 }} />}
                </Map>
              </div>
            )}
          </section>
        )}

        {error && <ErrorAlert message={error.message} />}
    </AppModal>
  );
}

/** Pencocokan kolom: tiap field layer -> kolom berkas, dengan contoh nilai dari fitur pertama yang terisi. */
export function ColumnMap({ fields, columns, sample, value, onChange }: {
  fields: Layer['fields']; columns: string[]; sample?: GeoJSON.FeatureCollection;
  value: Record<string, string>; onChange: (m: Record<string, string>) => void;
}) {
  const t = useT();
  if (!fields.length) return null;
  const issues = mapIssues(fields, value, sample);
  const example = (col?: string) => {
    if (!col) return undefined;
    const v = sample?.features.map((f) => f.properties?.[col]).find((x) => x !== null && x !== undefined && x !== '');
    return v === undefined ? undefined : String(v);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="section-title">{t('up.mapTitle')}</p>
        <p className="text-xs text-muted tabular-nums">{t('up.mapCount', { n: Object.keys(value).length, total: fields.length })}</p>
      </div>
      <div className="divide-y divide-separator overflow-hidden rounded-xl border border-separator">
        {fields.map((f) => {
          const col = value[f.key];
          const auto = !col && DERIVED.has(f.key);
          const items = [{ id: NONE, name: auto ? t('up.mapAuto') : t('up.mapNone') }, ...columns.map((c) => ({ id: c, name: c }))];
          const ex = example(col);
          return (
            <div key={f.key} className="grid grid-cols-1 items-center gap-x-3 gap-y-1 px-3 py-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,12rem)_minmax(0,1fr)]">
              <span className="text-sm text-heading break-words">{f.label}{f.required && <span className="text-danger" aria-hidden> *</span>}</span>
              <Select aria-label={t('up.mapFor', { field: f.label })} selectedKey={col ?? NONE}
                onSelectionChange={(k) => {
                  const { [f.key]: _drop, ...rest } = value;
                  onChange(k === null || k === NONE ? rest : { ...rest, [f.key]: String(k) });
                }}>
                <Select.Trigger className={cn('min-h-9 text-sm', !col && 'text-muted')}>
                  <Select.Value className="truncate" />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox items={items}>
                    {(it: { id: string; name: string }) => (
                      <ListBox.Item id={it.id} textValue={it.name}>{it.name}<ListBox.ItemIndicator /></ListBox.Item>
                    )}
                  </ListBox>
                </Select.Popover>
              </Select>
              {issues[f.key] ? (
                <span className="text-xs text-danger">
                  {f.type === 'select' ? t('up.mapNotOption', { n: fmt(issues[f.key]!), opts: f.options!.join(', ') }) /* Pilihan tanpa opsi menerima nilai apa pun (validRaw), jadi isu Pilihan selalu punya opsi */
                    : t('up.mapNotType', { n: fmt(issues[f.key]!), type: t(`fld.type.${f.type}`).toLowerCase() })}
                </span>
              ) : (
                <span className={cn('truncate text-xs', ex ? 'text-foreground' : 'text-muted')} title={ex}>
                  {ex ?? (auto ? t('up.mapAutoHint') : col ? t('up.mapEmpty') : '')}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <Card variant="secondary" className="gap-0.5 rounded-xl p-3">
    <p className="font-heading text-lg font-medium">{value}</p>
    <p className="text-xs text-muted">{label}</p>
  </Card>
);

/** Mode simpan: dua pilihan sebaris; Ganti Semua bernada bahaya karena menghapus fitur yang ada. */
const MODES = [
  { value: 'append', label: 'up.append', Icon: Plus, tone: 'accent' },
  { value: 'replace', label: 'up.replace', Icon: ArrowRotateLeft, tone: 'danger' },
] as const;

/** Langkah unggah: nomor (centang bila selesai) + nama, dihubungkan garis yang mengisi lebar sampai ujung kanan. */
function Stepper({ step, labels, label: name }: { step: number; labels: string[]; label: string }) {
  return (
    <ol className="flex w-full items-center gap-2 text-xs" aria-label={name}>
      {labels.map((label, i) => (
        <li key={label} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-2', i > 0 && 'min-w-0 flex-1')}>
          {i > 0 && <span aria-hidden className={cn('h-px min-w-4 flex-1', i <= step ? 'bg-accent' : 'bg-separator')} />}
          <span aria-hidden className={cn('grid size-5 place-items-center rounded-full text-[11px] font-medium tabular-nums',
            i < step ? 'bg-accent text-accent-foreground' : i === step ? 'border border-accent text-accent' : 'border border-separator text-muted')}>
            {i < step ? <Check className="size-3" /> : i + 1}
          </span>
          <span className={cn('whitespace-nowrap', i === step ? 'font-medium text-heading' : i < step ? 'text-foreground' : 'text-muted')}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

const ACCEPT = '.zip,.shp,.shx,.dbf,.prj,.cpg,.geojson,.json,.csv,application/zip,application/geo+json,application/json,text/csv';
const FORMATS = [['up.fmt.shp', 'up.fmt.shpReq', FileZipper, '.zip .shp'], ['up.fmt.geojson', 'up.fmt.geojsonReq', FileCode, '.geojson .json'], ['up.fmt.csv', 'up.fmt.csvReq', LayoutCells, '.csv']] as const;

/**
 * Pemilih berkas spasial (Shapefile .zip atau .shp/.shx/.dbf/.prj lepas, GeoJSON, CSV): satu baris seret-lepas dengan
 * tombol Pilih Berkas, lalu baris berkas terpilih (format, nama, ukuran, Ganti). Komponen Shapefile lepas digabung jadi
 * satu .zip di browser. Panduan tiga format tampil sebagai kartu ringkas hanya sebelum berkas dipilih.
 * Dipakai Unggah Data dan Layer Baru.
 */
export function FilePicker({ file, onPick }: { file: File | null; onPick: (f?: File) => void }) {
  const t = useT();
  const [drag, setDrag] = useState(false);
  // Komponen Shapefile lepas dizip dulu (async); berkas lain langsung dipilih.
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.some((f) => SHP_PARTS.test(f.name))) void bundleUpload(files).then(onPick);
    else onPick(files[0]);
  };
  const input = <input type="file" multiple accept={ACCEPT} className="sr-only" aria-label={t('up.file')} onChange={(e) => take(e.target.files)} />;
  return (
    <div className="flex flex-col gap-2" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files); }}>
      {file ? (
        <div className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors', drag ? 'border-accent bg-accent/5' : 'border-separator')}>
          <span className="grid h-8 min-w-12 place-items-center rounded-md bg-default px-1.5 font-mono text-[11px] font-medium text-heading">
            {file.name.split('.').pop()}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-heading" title={file.name}>{file.name}</span>
            <span className="text-xs text-muted tabular-nums">{fileSize(file.size)}</span>
          </span>
          <label className={cn(buttonVariants({ variant: 'tertiary', size: 'sm' }), 'cursor-pointer focus-within:ring-2 focus-within:ring-focus')}>
            {t('up.change')}{input}
          </label>
        </div>
      ) : (
        // Seluruh area = tombol pemilih berkas (label), jadi tidak perlu tombol terpisah.
        <label className={cn('group flex cursor-pointer flex-col items-center gap-2.5 rounded-xl border border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2 focus-within:ring-focus',
          drag ? 'border-accent bg-accent/5' : 'border-field-border bg-default/30 hover:border-accent/60 hover:bg-default/50')}>
          <span aria-hidden className={cn('grid size-10 place-items-center rounded-full bg-surface shadow-sm ring-1 ring-separator transition-colors group-hover:text-accent', drag ? 'text-accent' : 'text-muted')}>
            <ArrowUpFromSquare className="size-[18px]" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm text-heading">{drag ? t('up.drop') : <><span className="font-medium text-accent group-hover:underline">{t('up.choose')}</span> {t('up.drag')}</>}</span>
            <span className="text-xs text-muted">{t('up.accepts')}</span>
          </span>
          {input}
        </label>
      )}
      {!file && (
        <>
          {/* Ketentuan format dilipat (details bawaan browser): dibuka bila perlu, daftar bergulir bila sempit. */}
          <details className="group/fmt rounded-xl border border-separator text-xs">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2 font-medium text-heading hover:bg-default/40 [&::-webkit-details-marker]:hidden">
            {t('up.formats')}
            <ChevronDown className="size-3.5 shrink-0 text-muted transition-transform group-open/fmt:rotate-180" aria-hidden />
          </summary>
          <ul aria-label={t('up.formats')} className="max-h-40 divide-y divide-separator overflow-y-auto border-t border-separator">
            {FORMATS.map(([name, req, Icon, ext]) => (
              <li key={name} className="flex items-center gap-3 px-3 py-2.5">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-default text-muted"><Icon className="size-3.5" /></span>
                <span className="w-20 shrink-0 font-medium text-heading">{t(name)}</span>
                <span className="min-w-0 flex-1 text-muted">{t(req)}</span>
                <code className="hidden shrink-0 rounded bg-default px-1.5 py-0.5 font-mono text-[11px] text-foreground sm:block">{ext}</code>
              </li>
            ))}
          </ul>
          <p className="border-t border-separator px-3 py-2 text-muted">{t('up.req.crs')}</p>
          </details>
        </>
      )}
    </div>
  );
}

/** Ukuran berkas terbaca: < 1 MB ditulis dalam KB (bukan "0 MB"). */
const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${fmt(Math.max(1, Math.round(bytes / 1024)))} KB` : `${fmt(bytes / 1024 / 1024)} MB`);

/** Pratinjau layer titik: MapGeoJSON (mapcn) hanya menggambar isian & garis, jadi titik digambar sebagai lingkaran di sini. */
function SamplePoints({ data, color }: { data: GeoJSON.FeatureCollection; color: string }) {
  const { map, isLoaded } = useMap();
  const id = `sample-points-${useId()}`;
  useEffect(() => {
    if (!map || !isLoaded) return;
    map.addSource(id, { type: 'geojson', data });
    map.addLayer({ id, type: 'circle', source: id, paint: { 'circle-radius': 5, 'circle-color': color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } });
    return () => {
      // Layer/source bisa sudah hilang (peta dihancurkan atau gaya dimuat ulang): galat dibuang.
      try { map.removeLayer(id); map.removeSource(id); } catch { /* gaya peta sedang dimuat ulang */ }
    };
  }, [map, isLoaded, id, data, color]);
  return null;
}
