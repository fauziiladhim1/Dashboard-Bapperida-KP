import { Button, Chip, DateField, DateRangePicker, Label, RangeCalendar, Table, type DateRange } from '@heroui/react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUturnCcwLeft } from '@gravity-ui/icons';
import { useState } from 'react';
import { Pagination } from '@/components/common/Pagination';
import { Panel } from '@/components/common/Panel';
import { CalendarNav } from '@/components/common/CalendarNav';
import { endpoints, refreshData, type AuditRow } from '@/lib/api';
import { confirmEdit, toast, toastError } from '@/lib/notify';
import { fmtDateTime } from '@/lib/format';
import { auditText } from '@/lib/i18n';
import { useT } from '@/lib/prefs';

/** Aksi fitur yang bisa dibatalkan dari log (hapus permanen & unggah mode ganti tidak). */
const REVERTIBLE = new Set(['create', 'delete', 'restore', 'bulk-delete', 'bulk-restore']);
const canRevert = (a: AuditRow) => a.entity === 'feature' && (REVERTIBLE.has(a.action) || (a.action === 'update' && changes(a).length > 0));
const show = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : String(v));
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Atribut yang diubah satu entri `update` fitur: "kunci: lama → baru". */
const changes = (a: AuditRow) => {
  const { before = {}, after } = a.detail ?? {};
  return after ? Object.keys(after).filter((k) => !same(before[k], after[k])).map((k) => `${a.labels?.[k] ?? k}: ${show(before[k])} → ${show(after[k])}`) : [];
};

export default function AuditPage() {
  const t = useT();
  const qc = useQueryClient();
  // Urungkan/ulangi: kembalikan atribut ke sebelum perubahan ini; hasilnya jadi entri baru yang juga bisa dikembalikan.
  const revert = useMutation({
    mutationFn: endpoints.revertChange,
    onSuccess: (r) => { toast(t('log.reverted'), 'success', r.conflicts.length ? t('log.conflicts', { keys: r.conflicts.join(', ') }) : undefined); return refreshData(qc, ['audit']); },
    onError: (e) => toastError(e.message),
  });
  const ask = async (a: AuditRow) => {
    if (await confirmEdit({ title: t('log.revertTitle'), text: t('log.revertText'), confirm: t('log.revert'), cancel: t('confirm.no'), subject: changes(a).join('; ') || auditText(t, a) })) revert.mutate(a.id);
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
                        <p className="min-w-0 flex-1 text-xs break-words text-muted">{changes(a).slice(0, 4).join('; ')}{changes(a).length > 4 && ' …'}</p>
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
