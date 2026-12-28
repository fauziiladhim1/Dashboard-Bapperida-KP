import { Button, Chip, DateField, DateRangePicker, Label, RangeCalendar, Table, type DateRange } from '@heroui/react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUturnCcwLeft } from '@gravity-ui/icons';
import { useState } from 'react';
import { Pagination } from '@/components/common/Paginasi';
import { Panel } from '@/components/common/Panel';
import { CalendarNav } from '@/components/common/NavigasiKalender';
import { endpoints, refreshData, type AuditRow } from '@/lib/Api';
import { confirmEdit, toast, toastError } from '@/lib/Notifikasi';
import { fmtDateTime } from '@/lib/Format';
import { auditText, type Key } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';

/** Aksi fitur yang bisa dibatalkan dari log (hapus permanen & unggah mode ganti tidak). */
const REVERTIBLE = new Set(['create', 'delete', 'restore', 'bulk-delete', 'bulk-restore']);
const canRevert = (a: AuditRow) => a.entity === 'feature' && !a.gone && (REVERTIBLE.has(a.action) || (a.action === 'update' && changes(a).length > 0));
const show = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : String(v));
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Atribut keputusan & urgensi (bukan field layer): label diambil dari form Notulensi & Keputusan. */
const DECISION_LABELS: Record<string, Key> = { keputusan: 'decision.label', urgensi: 'urg.label', tanggal_keputusan: 'decision.date',
  pj_keputusan: 'decision.pic', catatan_keputusan: 'decision.note', anggaran: 'decision.budget', sumber_dana: 'decision.fund',
  tahun_target: 'decision.target', tanggal_selesai: 'decision.doneDate' };
/** Atribut yang diubah satu entri `update` fitur: "label: lama → baru" (`name` = label atribut di luar field layer). */
const changes = (a: AuditRow, name: (k: string) => string = (k) => k) => {
  const { before = {}, after } = a.detail ?? {};
  return after ? Object.keys(after).filter((k) => !same(before[k], after[k])).map((k) => `${a.labels?.[k] ?? name(k)}: ${show(before[k])} → ${show(after[k])}`) : [];
};

export default function AuditPage() {
  const t = useT();
  const qc = useQueryClient();
  const name = (k: string) => (DECISION_LABELS[k] ? t(DECISION_LABELS[k]) : k);
  // Urungkan/ulangi: kembalikan atribut ke sebelum perubahan ini; hasilnya jadi entri baru yang juga bisa dikembalikan.
  const revert = useMutation({
    mutationFn: endpoints.revertChange,
    onSuccess: (r) => { toast(t('log.reverted'), 'success', r.conflicts.length ? t('log.conflicts', { keys: r.conflicts.join(', ') }) : undefined); return refreshData(qc, ['audit']); },
    onError: (e) => toastError(e.message),
  });
  const ask = async (a: AuditRow) => {
    if (await confirmEdit({ title: t('log.revertTitle'), text: t('log.revertText'), confirm: t('log.revert'), cancel: t('confirm.no'), subject: changes(a, name).join('; ') || auditText(t, a) })) revert.mutate(a.id);
  };
  const [page, setPage] = useState(1);
  const [range, setRange] = useState<DateRange | null>(null);
  const from = range?.start.toString();
  const to = range?.end.toString();
  const { data } = useQuery({ queryKey: ['audit', page, from, to], queryFn: () => endpoints.audit(page, from, to), placeholderData: keepPreviousData });
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

  return (
    <Panel title={t('log.title')} subtitle={t('log.sub')}>
      <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} className="w-full sm:w-80">
        <Label>{t('log.range')}</Label>
        <DateField.Group>
          <DateField.InputContainer>
            <DateField.Input slot="start">{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
            <DateRangePicker.RangeSeparator />
            <DateField.Input slot="end">{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          </DateField.InputContainer>
          <DateField.Suffix>
            <DateRangePicker.Trigger><DateRangePicker.TriggerIndicator /></DateRangePicker.Trigger>
          </DateField.Suffix>
        </DateField.Group>
        <DateRangePicker.Popover>
          <RangeCalendar aria-label={t('log.range')} className="relative">
            <RangeCalendar.Header>
              <CalendarNav />
              <RangeCalendar.NavButton slot="previous" />
              <RangeCalendar.NavButton slot="next" />
            </RangeCalendar.Header>
            <RangeCalendar.Grid>
              <RangeCalendar.GridHeader>{(day) => <RangeCalendar.HeaderCell>{day}</RangeCalendar.HeaderCell>}</RangeCalendar.GridHeader>
              <RangeCalendar.GridBody>{(date) => <RangeCalendar.Cell date={date} />}</RangeCalendar.GridBody>
            </RangeCalendar.Grid>
          </RangeCalendar>
        </DateRangePicker.Popover>
      </DateRangePicker>
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label={t('log.title')} className="min-w-[560px]">
            <Table.Header>
              <Table.Column isRowHeader>{t('log.time')}</Table.Column>
              <Table.Column>{t('log.user')}</Table.Column>
              <Table.Column>{t('log.activity')}</Table.Column>
              <Table.Column>IP</Table.Column>
            </Table.Header>
            <Table.Body renderEmptyState={() => <p className="py-12 text-center text-sm text-muted">{t('common.noData')}</p>}>
              {(data?.data ?? []).map((a) => (
                <Table.Row key={a.id} id={a.id}>
                  <Table.Cell className="text-xs whitespace-nowrap text-muted">{fmtDateTime(a.createdAt)}</Table.Cell>
                  <Table.Cell className="font-medium">{a.userName ?? t('common.system')}</Table.Cell>
                  <Table.Cell>
                    <Chip size="sm" variant="soft" className="mr-2">{a.action}</Chip>{auditText(t, a)}
                    {a.detail?.revertOf && <span className="ml-1 text-xs text-muted">{t('log.revertOf')}</span>}
                    {/* Atribut yang berubah + tombol kembalikan (hanya perubahan atribut fitur). */}
                    {canRevert(a) && (
                      <div className="mt-1 flex flex-wrap items-start gap-2">
                        <p className="min-w-0 flex-1 text-xs break-words text-muted">{changes(a, name).slice(0, 4).join('; ')}{changes(a).length > 4 && ' …'}</p>
                        <Button size="sm" variant="tertiary" isDisabled={revert.isPending} onPress={() => void ask(a)}>
                          <ArrowUturnCcwLeft className="size-3.5" /> {t('log.revert')}
                        </Button>
                      </div>
                    )}
                  </Table.Cell>
                  <Table.Cell className="font-mono text-xs text-muted">{a.ip}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      <Pagination page={page} pages={pages} onChange={setPage} className="justify-end" />
    </Panel>
  );
}
