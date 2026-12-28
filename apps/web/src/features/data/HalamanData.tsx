import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { activeFields } from '@/lib/GayaLayer';
import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, CircleCheck, Eye, FileCode, FileZipper, Layers, LayoutCells, ListUl, Pencil, Plus, TrashBin } from '@gravity-ui/icons';
import { Button, Card, Checkbox, Chip, Dropdown, Kbd, Label, ListBox, SearchField, Select, Spinner, Table, type Selection, type SortDescriptor } from '@heroui/react';
import { AnimatePresence, m } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { SPRING } from '@/components/common/Animasi';
import { featureLabel } from '@/components/map/LapisanPeta';
import { KecamatanSelect } from '@/components/common/PilihKecamatan';
import { Pagination } from '@/components/common/Paginasi';
import { Tip } from '@/components/common/Petunjuk';
import { canEdit, useMe } from '@/hooks/Autentikasi';
import { endpoints, refreshData } from '@/lib/Api';
import { cn, sentenceCase } from '@/lib/Utilitas';
import { fmt, fmtDateTime } from '@/lib/Format';
import { confirmDanger, toast, toastError } from '@/lib/Notifikasi';
import { useT } from '@/lib/Preferensi';
import type { Feature, Layer } from '@/lib/Tipe';
import { hasDocs, needsDecision, urgencyOf } from '@/lib/Urgensi';
import { useSettings } from '@/lib/Pengaturan';
import { UrgencyBadge } from '@/components/common/LencanaUrgensi';
import { DecisionDialog } from './DialogKeputusan';
import { FeatureDialog } from './DialogFitur';
import { LayerDialog } from './DialogLayer';
import { UploadDialog } from './DialogUnggah';
import { FieldsDialog } from './DialogField';
import { isNumeric, showValue } from '@/lib/TipeField';
import { TrashTable } from './TabelSampah';

export default function DataPage() {
  const t = useT();
  // ponytail: default ke layer kondisi jalan terbaru (paling sering diedit); naikkan tahunnya saat seri 2027 diimpor.
  const { slug = 'jalan-kabupaten' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const editor = canEdit(me);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  // Kata kunci yang sudah di-debounce (lihat DataSearch); ketikan sendiri tidak me-render ulang halaman/tabel.
  const [query, setQuery] = useState('');
  const onSearch = (v: string) => { setQuery(v); setPage(1); setChecked(new Set()); };
  // Urutan dari header kolom (klik = naik, klik lagi = turun). Kunci = kolom tetap (tahun_data, updated_at) atau atribut.
  const [sort, setSort] = useState<{ key: string; order: 'asc' | 'desc' } | null>(null);
  const kec = params.get('kec') ?? undefined;
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<null | 'upload' | 'layer' | 'fields'>(null);
  // Aktif = data yang tampil di peta/Ringkasan; Terhapus = tempat sampah (soft delete) layer ini, hanya untuk editor.
  const [view, setView] = useState<'active' | 'trash'>('active');
  // Ganti layer (pemilih, layer baru, tautan): kembali ke tab Aktif, halaman 1, tanpa urutan & centang layer sebelumnya.
  // Disetel saat render (bukan remount lewat key): remount saat dialog Layer Baru masih terbuka menelan klik pertama berikutnya.
  const [shownSlug, setShownSlug] = useState(slug);
  if (shownSlug !== slug) { setShownSlug(slug); setView('active'); setPage(1); setSort(null); setChecked(new Set()); }

  const layers = useQuery({ queryKey: ['layers'], queryFn: endpoints.layers });
  const layer = layers.data?.find((l) => l.slug === slug);
  const list = useQuery({
    queryKey: ['features', slug, page, limit, query, kec, sort],
    queryFn: ({ signal }) => endpoints.features(slug, { page, limit, q: query, kecamatan: kec, ...(sort && { sort: sort.key, order: sort.order }) }, signal),
    placeholderData: keepPreviousData,
    enabled: Boolean(layer),
  });

  const editId = params.get('edit');
  // Ubah satu parameter URL tanpa menghapus yang lain (mis. filter kecamatan tetap saat dialog dibuka).
  const setParam = (key: string, value?: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value);
    else next.delete(key);
    return next;
  }, { replace: true });
  const setEdit = (id: string | null) => setParam('edit', id);
  const setKec = (k?: string) => { setPage(1); setChecked(new Set()); setParam('kec', k); };

  const refresh = () => {
    setChecked(new Set());
    // ['feature', id] juga: tanpa ini membuka ulang fitur < 60 dtk setelah simpan menampilkan nilai lama, dan simpan lagi menimpanya.
    // Ringkasan (statistik, deret waktu, ruas) ikut: refreshData membuat semua query data basi.
    // 'alerts': keputusan baru langsung mengurangi angka lonceng peringatan di header.
    return refreshData(qc, ['features', 'feature', 'layers', 'alerts']);
  };

  const remove = useMutation({
    mutationFn: (ids: number[]) => endpoints.bulkDelete(slug, ids),
    onSuccess: async (_r, ids) => {
      toast(t('data.trashed', { n: ids.length }));
      await refresh();
    },
    onError: (e) => toastError(e.message),
  });

  const confirmDelete = async (ids: number[]) => {
    const one = ids.length === 1 ? rows.find((r) => Number(r.id) === ids[0]) : undefined;
    const ok = await confirmDanger({
      title: t('data.confirmTitle', { n: ids.length }), text: t('data.confirmSoft'), confirm: t('confirm.yesDelete'), cancel: t('confirm.no'),
      subject: one && layer ? featureLabel(one.properties, layer, one.id) : undefined,
    });
    if (ok) remove.mutate(ids);
  };

  const dropLayer = useMutation({
    mutationFn: (id: number) => endpoints.deleteLayer(id),
    onSuccess: () => { toast(t('data.layerDeleted', { name: layer!.name })); void refreshData(qc); navigate('/data'); },
    onError: (e) => toastError(e.message),
  });
  const confirmDeleteLayer = async () => {
    const ok = await confirmDanger({
      title: t('data.deleteLayerTitle'), text: t('data.deleteLayerText', { n: fmt(list.data!.total) }), confirm: t('confirm.yesDelete'), cancel: t('confirm.no'),
      subject: layer!.name,
    });
    if (ok) dropLayer.mutate(layer!.id);
  };

  const urgencyRules = useSettings().data?.urgensi;
  const docs = !!layer && hasDocs(layer);
  // Kolom keputusan hanya untuk layer yang datanya berubah & bisa ditindaklanjuti (needsDecision); dokumentasi foto hanya
  // layer berkondisi (`docs`). Data rujukan statis (batas administrasi, bahaya, ...) tanpa kolom ini.
  const decisionCol = !!layer && (docs || needsDecision(layer, urgencyRules));
  // Semua field aktif (seperti tabel atribut QGIS), tabel bergulir horizontal; layer tanpa skema: semua kunci baris pertama.
  const columns = layer ? (activeFields(layer).length ? activeFields(layer).map((f) => ({ key: f.key, label: f.label, num: isNumeric(f.type) })) : Object.keys(list.data?.data[0]?.properties ?? {}).map((k) => ({ key: k, label: k, num: false }))) : [];
  const writable = editor && layer && !layer.sourceLayerId;
  // `?keputusan=<id>` (dari lonceng peringatan): buka notulensi & keputusan fitur itu, di halaman tabel mana pun ia berada.
  const decisionId = params.get('keputusan');
  const decision = useQuery({ queryKey: ['feature', decisionId], queryFn: () => endpoints.feature(decisionId!), enabled: Boolean(decisionId && writable) });
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / limit));

  const rows = list.data?.data ?? [];
  const onSelect = (keys: Selection) => setChecked(new Set(keys === 'all' ? rows.map((r) => Number(r.id)) : [...keys].map(Number)));
  const sortDescriptor: SortDescriptor | undefined = sort ? { column: sort.key, direction: sort.order === 'asc' ? 'ascending' : 'descending' } : undefined;
  const onSort = (d: SortDescriptor) => {
    setPage(1);
    setChecked(new Set());
    setSort({ key: String(d.column), order: d.direction === 'descending' ? 'desc' : 'asc' });
  };
  /** Kolom yang bisa diurutkan dari header; judul tidak dipatah agar tidak menumpuk/terpotong. */
  const sortable = (id: string, label: ReactNode) => (
    <Table.Column key={id} id={id} allowsSorting className="whitespace-nowrap">
      {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>{label}</Table.SortableColumnHeader>}
    </Table.Column>
  );
  // Pintasan "/" memfokuskan pencarian (ditampilkan sebagai Kbd di kolom cari).
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Pemilih data: semua layer peta (data tanpa koordinat tidak dikelola di sini).
  const picker = (
    <Select aria-label={t('data.pickLayer')} selectedKey={slug} className="w-full sm:w-80"
      onSelectionChange={(s) => { navigate(`/data/${String(s)}${kec ? `?kec=${encodeURIComponent(kec)}` : ''}`); }}>
      <Select.Trigger className="text-sm">
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {(layers.data ?? []).map((l) => <ListBox.Item key={l.slug} id={l.slug} textValue={l.name}>{l.name}<ListBox.ItemIndicator /></ListBox.Item>)}
        </ListBox>
      </Select.Popover>
    </Select>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-4 p-6">
        {/* Baris 1: pemilih layer + aksi; baris 2: keterangan layer berlabel (tidak berdesakan di antara keduanya). */}
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            {picker}
          </div>
          <div className="flex flex-wrap gap-2">
            {writable && (
              <>
                <Button onPress={() => setEdit('new')}><Plus className="size-4" /> {t('data.add')}</Button>
                <Button variant="secondary" onPress={() => setDialog('upload')}><ArrowUpFromLine className="size-4" /> {t('data.upload')}</Button>
              </>
            )}
            <Dropdown>
              <Button variant="secondary"><ArrowDownToLine className="size-4" /> {t('data.export')}<ChevronDown className="size-4 text-muted" aria-hidden /></Button>
              <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label={t('data.export')}>
                  <Dropdown.Item id="geojson" href={endpoints.exportUrl(slug, 'geojson', kec)} download textValue="GeoJSON"><FileCode className="size-4 text-muted" /><Label>GeoJSON</Label></Dropdown.Item>
                  <Dropdown.Item id="csv" href={endpoints.exportUrl(slug, 'csv', kec)} download textValue="CSV (Excel)"><LayoutCells className="size-4 text-muted" /><Label>CSV (Excel)</Label></Dropdown.Item>
                  <Dropdown.Item id="shp" href={endpoints.exportUrl(slug, 'shp', kec)} download textValue="Shapefile (SHP)"><FileZipper className="size-4 text-muted" /><Label>Shapefile (SHP, .zip)</Label></Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
            {/* Aksi tingkat layer (skema field & popup ala QGIS, layer baru) dikumpulkan di satu menu, terpisah dari aksi data. */}
            {editor && (
              <Dropdown>
                <Button variant="secondary"><Layers className="size-4" /> {t('data.layerMenu')}<ChevronDown className="size-4 text-muted" aria-hidden /></Button>
                <Dropdown.Popover placement="bottom end">
                  <Dropdown.Menu aria-label={t('data.layerMenu')} onAction={(k) => (k === 'delete' ? void confirmDeleteLayer() : setDialog(k as 'fields' | 'layer'))}
                    // Hapus layer menunggu jumlah fitur termuat: konfirmasi menyebut berapa fitur yang ikut terhapus.
                    disabledKeys={[...(layer ? [] : ['fields']), ...(layer && list.data ? [] : ['delete'])]}>
                    <Dropdown.Item id="fields" textValue={t('fld.open')}><ListUl className="size-4 text-muted" /><Label>{t('fld.open')}</Label></Dropdown.Item>
                    <Dropdown.Item id="layer" textValue={t('data.newLayer')}><Plus className="size-4 text-muted" /><Label>{t('data.newLayer')}</Label></Dropdown.Item>
                    {/* Hapus layer = superadmin saja (sama dengan API); fitur & fotonya ikut terhapus permanen. */}
                    {me?.role === 'superadmin' ? <Dropdown.Item id="delete" variant="danger" textValue={t('data.deleteLayer')}><TrashBin className="size-4" /><Label>{t('data.deleteLayer')}</Label></Dropdown.Item> : null}
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
            )}
          </div>
        </div>
        {layer && <LayerMeta layer={layer} />}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {/* Pencarian dan filter kecamatan dipakai kedua tab (Aktif & Terhapus). */}
          <DataSearch inputRef={searchRef} onSearch={onSearch} busy={list.isFetching && !!query} />
          <KecamatanSelect value={kec} onChange={setKec} className="w-full sm:w-60" />
          {writable && (
            // Aktif | Terhapus di ujung kanan baris filter: satu baris kontrol, bukan baris sendiri.
            <div role="radiogroup" aria-label={t('trash.view')} className="flex h-10 w-fit shrink-0 items-center rounded-lg bg-default p-0.5 sm:ml-auto">
              {([['active', t('trash.active')], ['trash', t('trash.tab')]] as const).map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={view === id} onClick={() => { setView(id); setChecked(new Set()); }}
                  className={`flex h-9 items-center gap-1.5 rounded-md px-3 text-sm ${view === id ? 'bg-surface font-medium text-heading shadow-sm' : 'text-muted hover:text-heading'}`}>
                  {id === 'trash' ? <TrashBin className="size-3.5" aria-hidden /> : <CircleCheck className="size-3.5" aria-hidden />}{label}
                </button>
              ))}
            </div>
          )}
        </div>
        {writable && view === 'trash' && layer ? <TrashTable key={`${query}|${kec ?? ''}`} layer={layer} q={query} kec={kec} /> : (<>
        {/* Redup hanya bila hasil baru > 300 ms (delay transisi): ketikan cepat tidak membuat tabel berkedip. */}
        <Table className={`data-table transition-opacity ${list.isPlaceholderData ? 'opacity-60 delay-300 duration-200' : 'duration-100'}`}>
          <Table.ScrollContainer>
            <Table.Content aria-label={layer?.name ?? t('nav.data')} className="min-w-[640px]"
              selectionMode={writable ? 'multiple' : 'none'} selectedKeys={new Set([...checked].map(String))} onSelectionChange={onSelect}
              sortDescriptor={sortDescriptor} onSortChange={onSort}>
              <Table.Header>
                {[
                  ...(writable ? [<Table.Column key="sel" className="w-14"><Checkbox aria-label={t('data.selectAll')} slot="selection"><Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control></Checkbox.Content></Checkbox></Table.Column>] : []),
                  // No = nomor urut baris di semua halaman (bukan ID basis data); ID tetap di dialog fitur dan label aksi.
                  <Table.Column key="no" isRowHeader className="w-14 whitespace-nowrap">{t('common.no')}</Table.Column>,
                  ...columns.map((c) => sortable(c.key, c.label)),
                  // Kolom dokumentasi hanya untuk layer berkondisi (Kondisi Jalan, PJU, Utilitas); data statis tidak.
                  // Urgensi | foto dokumentasi | keputusan: tiga kolom sendiri (rata tengah), bukan tiga isi berjejal di satu sel.
                  ...(decisionCol ? [
                    <Table.Column key="urg" className="whitespace-nowrap">{t('urg.label')}</Table.Column>,
                    ...(docs ? [<Table.Column key="docs" className="whitespace-nowrap">{t('doc.title')}</Table.Column>] : []),
                    <Table.Column key="decision" className="whitespace-nowrap">{t('decision.label')}</Table.Column>,
                  ] : []),
                  sortable('tahun_data', t('data.tahunData')),
                  sortable('updated_at', t('data.updated')),
                  <Table.Column key="act" className="whitespace-nowrap">{t('data.actions')}</Table.Column>,
                ]}
              </Table.Header>
              <Table.Body renderEmptyState={() => (
                <p className="py-12 text-center text-sm text-muted">{layers.data && !layer ? t('data.layerMissing') : list.isPending ? t('common.loading') : t('common.noData')}</p>
              )}>
                {rows.map((f, i) => (
                  <Table.Row key={f.id} id={String(f.id)}>
                    {[
                      ...(writable ? [<Table.Cell key="sel"><Checkbox aria-label={t('data.select', { id: f.id })} slot="selection"><Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control></Checkbox.Content></Checkbox></Table.Cell>] : []),
                      <Table.Cell key="no" className="text-muted tabular-nums">{(page - 1) * limit + i + 1}</Table.Cell>,
                      // Satu baris per fitur, rata tengah seperti kolom lain: isi panjang dipotong (lengkapnya di tooltip).
                      ...columns.map((c) => {
                        const v = f.properties[c.key];
                        const text = v == null || v === '' ? '–' : showValue(v);
                        // Kolom kelas layer (mis. kondisi jalan): titik warna sama dengan legenda peta.
                        const dot = c.key === layer?.style.classField && v != null ? layer.style.classes?.[String(v)] : undefined;
                        return <Table.Cell key={c.key} className={cn('max-w-60 truncate whitespace-nowrap', c.num && 'tabular-nums')}>
                          {dot && <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ backgroundColor: dot }} />}<span title={text}>{text}</span></Table.Cell>;
                      }),
                      ...(decisionCol ? docCells(layer!, f, Boolean(writable), refresh) : []),
                      <Table.Cell key="tahun_data" className="tabular-nums">{f.tahunData}</Table.Cell>,
                      <Table.Cell key="updated_at" className="whitespace-nowrap text-muted">{fmtDateTime(f.updatedAt)}</Table.Cell>,
                      <Table.Cell key="act" className="whitespace-nowrap">
                        <Tip label={writable ? t('common.edit') : t('common.view')}>
                          <Button isIconOnly size="sm" variant="ghost" onPress={() => setEdit(f.id)} aria-label={`${writable ? t('common.edit') : t('common.view')} ${f.id}`} className="tone-accent">
                            {writable ? <Pencil className="size-4" /> : <Eye className="size-4" />}
                          </Button>
                        </Tip>
                        {writable && (
                          <Tip label={t('common.delete')}>
                            <Button isIconOnly size="sm" variant="ghost" onPress={() => confirmDelete([Number(f.id)])} aria-label={`${t('common.delete')} ${f.id}`} className="tone-danger"><TrashBin className="size-4" /></Button>
                          </Tip>
                        )}
                      </Table.Cell>,
                    ]}
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>

        <div className="flex flex-col items-center justify-between gap-3 text-sm text-muted md:flex-row">
          <span className="shrink-0 whitespace-nowrap">{t('data.count', { n: fmt(list.data?.total ?? 0) })}</span>
          {/* Seleksi hanya untuk baris yang terlihat: pindah halaman mengosongkannya agar hapus massal tidak mengenai baris tersembunyi. */}
          <Pagination page={page} pages={pages} onChange={(p) => { setPage(p); setChecked(new Set()); }}
            size={limit} onSize={(n) => { setLimit(n); setPage(1); setChecked(new Set()); }} />
        </div>
        </>)}
      </Card>

      <AnimatePresence>
        {writable && checked.size > 0 && (
          <m.div
            role="toolbar"
            aria-label={t('data.selection')}
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={SPRING}
            className="fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit items-center gap-2 rounded-[calc(var(--radius-control)+0.5rem)] border border-border bg-surface py-2 pr-2 pl-5 text-sm text-foreground shadow-card-hover lg:bottom-8"
          >
            <span className="mr-2 font-medium tabular-nums">{t('data.selected', { n: checked.size })}</span>
            <Button size="sm" variant="ghost" onPress={() => setChecked(new Set())} className="text-muted hover:text-foreground">{t('common.cancel')}</Button>
            <Button size="sm" variant="danger" onPress={() => confirmDelete([...checked])}><TrashBin className="size-4" /> {t('data.deleteSelected', { n: checked.size })}</Button>
          </m.div>
        )}
      </AnimatePresence>

      {layer && writable && decision.data && (
        <DecisionDialog f={decision.data} layer={layer} subject={featureLabel(decision.data.properties, layer, decision.data.id)}
          onClose={() => setParam('keputusan', null)} onSaved={refresh} />
      )}
      {layer && editId && <FeatureDialog layer={layer} featureId={editId === 'new' ? null : editId} readOnly={!writable} onClose={() => setEdit(null)} onSaved={refresh} />}
      {layer && dialog === 'fields' && <FieldsDialog key={layer.id} layer={layer} onClose={() => setDialog(null)} />}
      {layer && dialog === 'upload' && <UploadDialog layer={layer} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog === 'layer' && <LayerDialog used={(layers.data ?? []).map((l) => l.style.color)} categories={(layers.data ?? []).map((l) => l.category)} onClose={() => setDialog(null)} onSaved={(l) => { void refreshData(qc); navigate(`/data/${l.slug}`); }} />}
    </div>
  );
}

/** Sel urgensi, foto dokumentasi (layer berkondisi), dan keputusan; urutannya sama dengan kolom header. */
const docCells = (layer: Layer, f: Feature, writable: boolean, onSaved: () => unknown) => [
  <Table.Cell key="urg"><UrgencyCell layer={layer} f={f} /></Table.Cell>,
  ...(hasDocs(layer) ? [<Table.Cell key="docs"><PhotoCell layer={layer} f={f} /></Table.Cell>] : []),
  <Table.Cell key="decision"><DecisionCell layer={layer} f={f} writable={writable} onSaved={onSaved} /></Table.Cell>,
];

/** Urgensi tanpa latar (warna teks + ikon); label "Urgensi" sudah di header, jadi hanya tingkatnya. */
function UrgencyCell({ layer, f }: { layer: Layer; f: Feature }) {
  const settings = useSettings().data;
  const u = urgencyOf(layer, f.properties, settings?.urgensi);
  return u ? <UrgencyBadge short value={u} className="text-sm" /> : <span className="text-muted">–</span>;
}

/** Jumlah foto; "Belum ada" ditandai merah bila fitur berurgensi tinggi. */
function PhotoCell({ layer, f }: { layer: Layer; f: Feature }) {
  const t = useT();
  const settings = useSettings().data;
  const n = f.mediaCount ?? 0;
  const high = urgencyOf(layer, f.properties, settings?.urgensi) === 'tinggi';
  return <span className={cn('tabular-nums', !n && high ? 'text-danger' : 'text-muted')}>{n ? t('doc.photos', { n }) : t('doc.empty')}</span>;
}

/** Keputusan tindak lanjut: chip (warna dari pengaturan) yang membuka form notulensi. */
function DecisionCell({ layer, f, writable, onSaved }: { layer: Layer; f: Feature; writable: boolean; onSaved: () => unknown }) {
  const t = useT();
  const settings = useSettings().data;
  const keputusan = (f.properties.keputusan as string | null | undefined) ?? null;
  const catatan = (f.properties.catatan_keputusan as string | null | undefined) ?? null;
  const [open, setOpen] = useState(false);
  // Warna chip dari pengaturan keputusan (DB); keputusan lama yang sudah tidak ada di opsi = netral.
  const tone = settings?.keputusan.opsi.find((o) => o.nilai === keputusan)?.warna ?? 'default';
  const chip = keputusan
    ? <Chip size="sm" variant="soft" color={tone}>{keputusan}</Chip>
    : <span className="text-sm text-muted">{t('decision.none')}</span>;
  return (
    <>
      {writable ? (
        <Tip label={catatan ?? t('decision.label')}>
          <Button size="sm" variant="ghost" onPress={() => setOpen(true)} aria-label={t('decision.of', { id: f.id })} className="h-7 px-2">{chip}</Button>
        </Tip>
      ) : keputusan ? <span title={catatan ?? undefined}>{chip}</span> : <span className="text-muted">–</span>}
      {open && <DecisionDialog f={f} layer={layer} subject={featureLabel(f.properties, layer, f.id)} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}

function LayerMeta({ layer }: { layer: Layer }) {
  const t = useT();
  return (
    <dl className="-mt-1 flex flex-wrap items-center gap-x-6 gap-y-1 px-1 text-sm">
      <Meta label={t('data.category')}>{sentenceCase(layer.category)}</Meta>
      <Meta label={t('data.geometry')}>{t(`geom.${layer.geomType}`)}</Meta>
      {layer.year && <Meta label={t('data.year')}>{layer.year}</Meta>}
      {layer.sourceLayerId && <Chip size="sm" color="accent" variant="soft">{t('data.derived')}</Chip>}
    </dl>
  );
}

const Meta = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline gap-2">
    <dt className="text-muted">{label}</dt>
    <dd className="font-medium text-heading">{children}</dd>
  </div>
);

/**
 * Kolom cari dengan state ketikan sendiri: tiap huruf hanya me-render kolom ini, bukan tabel (koleksi react-aria mahal
 * dibangun ulang). Kata kunci dikirim ke induk 250 ms setelah berhenti mengetik (pola GlobalSearch); hapus = langsung.
 */
function DataSearch({ inputRef, onSearch, busy }: { inputRef: RefObject<HTMLInputElement | null>; onSearch: (q: string) => void; busy: boolean }) {
  const t = useT();
  const [q, setQ] = useState('');
  const sent = useRef('');
  useEffect(() => {
    const v = q.trim();
    if (v === sent.current) return;
    const id = setTimeout(() => { sent.current = v; onSearch(v); }, v ? 250 : 0);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps -- onSearch baru tiap render induk; cukup bereaksi pada ketikan
  return (
    <SearchField aria-label={t('data.search')} value={q} onChange={setQ} className="w-full sm:w-80">
      <SearchField.Group>
        <SearchField.SearchIcon />
        <SearchField.Input ref={inputRef} placeholder={t('data.search')} />
        {busy && <Spinner size="sm" className="mr-1 shrink-0" aria-label={t('common.loading')} />}
        {q ? <SearchField.ClearButton /> : <Kbd className="mr-2 hidden sm:inline-flex">/</Kbd>}
      </SearchField.Group>
    </SearchField>
  );
}
