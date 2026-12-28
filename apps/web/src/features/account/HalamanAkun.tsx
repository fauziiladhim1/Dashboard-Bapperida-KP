import { Eye, EyeSlash, Lock, Person, ShieldCheck } from '@gravity-ui/icons';
import { Alert, Button, Form, Input, InputGroup, Label, TextField } from '@heroui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Panel } from '@/components/common/Panel';
import { PasswordRules } from '@/features/auth/HalamanMasuk';
import { useMe } from '@/hooks/Autentikasi';
import { endpoints } from '@/lib/Api';
import { useT } from '@/lib/Preferensi';
import type { User } from '@/lib/Tipe';

/** Pengaturan akun sendiri: profil (nama) dan ganti password. Email & peran hanya bisa diubah superadmin. */
export default function AccountPage() {
  const t = useT();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const save = useMutation({
    mutationFn: endpoints.updateMe,
    onSuccess: (user) => qc.setQueryData<User>(['me'], (old) => ({ ...old, ...user })),
  });
  const [next, setNext] = useState(''); // password baru: checklist aturan langsung saat mengetik
  const pass = useMutation({
    mutationFn: async (f: FormData) => {
      if (f.get('newPassword') !== f.get('confirm')) throw new Error(t('acc.mismatch'));
      return endpoints.updateMe({ currentPassword: String(f.get('currentPassword')), newPassword: String(f.get('newPassword')) });
    },
  });
  if (!me) return null;

  const onProfile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save.mutate({ name: String(f.get('name')) });
  };
  const onPassword = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    pass.mutate(new FormData(form), { onSuccess: () => { form.reset(); setNext(''); } });
  };

  const initials = me.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    // Dua kartu sama tinggi, tombol simpan keduanya di garis dasar yang sama (footer mt-auto). Password (isian lebih banyak) lebih lebar.
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Panel lead title={t('acc.profile')} subtitle={t('acc.profileSub')} icon={Person} className="lg:col-span-5 h-full">
        {/* Identitas akun: siapa yang sedang diubah terlihat sebelum mengetik. Email & peran = teks terkunci, bukan isian abu-abu. */}
        <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-4">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-base font-medium text-accent-foreground">{initials}</span>
          <dl className="grid min-w-0 flex-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-muted">{t('auth.email')}</dt>
            <dd className="truncate font-medium text-heading">{me.email}</dd>
            <dt className="text-muted">{t('acc.role')}</dt>
            <dd className="font-medium text-heading">{t(`role.${me.role}`)}</dd>
          </dl>
        </div>
        <p className="flex items-start gap-2 text-sm leading-6 text-heading"><Lock className="mt-1 size-4 shrink-0 text-muted" aria-hidden />{t('acc.locked')}</p>
        </div>
        <Form onSubmit={onProfile} className="flex flex-1 flex-col gap-4">
          <Field name="name" label={t('auth.name')} defaultValue={me.name} required minLength={3} autoComplete="name" />
          <Status m={save} ok={t('acc.saved')} />
          <div className="mt-auto flex justify-end border-t border-border pt-4">
            <Button type="submit" isDisabled={save.isPending}>{t('common.save')}</Button>
          </div>
        </Form>
      </Panel>

      <Panel lead title={t('acc.password')} subtitle={t('acc.passwordSub')} icon={Lock} className="lg:col-span-7 h-full">
        <Form onSubmit={onPassword} className="flex flex-1 flex-col gap-4">
          <Field name="currentPassword" type="password" label={t('acc.current')} required autoComplete="current-password" />
          {/* Password baru dan ulangannya berdampingan (isian tidak selebar kartu), aturan di bawah keduanya. */}
          <div className="flex flex-col gap-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="newPassword" type="password" label={t('acc.new')} required minLength={12} autoComplete="new-password" onChange={setNext} />
              <Field name="confirm" type="password" label={t('acc.confirm')} required minLength={12} autoComplete="new-password" />
            </div>
            <PasswordRules value={next} />
          </div>
          <Status m={pass} ok={t('acc.passwordSaved')} />
          <div className="mt-auto flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm leading-6 text-heading"><ShieldCheck className="mt-1 size-4 shrink-0 text-muted" aria-hidden />{t('acc.passwordNote')}</p>
            <Button type="submit" isDisabled={pass.isPending} className="shrink-0">{t('acc.password')}</Button>
          </div>
        </Form>
      </Panel>
    </div>
  );
}

type FieldProps = { name?: string; label: string; type?: string; required?: boolean; minLength?: number; defaultValue?: string; autoComplete?: string; onChange?: (v: string) => void };

/** Isian teks; tipe password diberi tombol mata agar pengguna bisa melihat yang sedang diketik (hash tidak bisa dibaca). */
function Field({ name, label, type = 'text', required, minLength, defaultValue, onChange, ...input }: FieldProps) {
  const t = useT();
  const [show, setShow] = useState(false);
  const secret = type === 'password';
  return (
    <TextField name={name} type={secret && show ? 'text' : type} isRequired={required} minLength={minLength} defaultValue={defaultValue} onChange={onChange}
      className="flex flex-col gap-2">
      <Label className="text-sm font-medium text-heading">{label}</Label>
      {secret ? (
        <InputGroup>
          <InputGroup.Input {...input} />
          <InputGroup.Suffix className="border-0 ps-1 pe-1">
            <Button isIconOnly size="sm" variant="ghost" onPress={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}>
              {show ? <EyeSlash className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </InputGroup.Suffix>
        </InputGroup>
      ) : <Input {...input} />}
    </TextField>
  );
}

function Status({ m, ok }: { m: { error: Error | null; isSuccess: boolean }; ok: string }) {
  if (!m.error && !m.isSuccess) return null;
  return (
    <Alert status={m.error ? 'danger' : 'success'} role={m.error ? 'alert' : 'status'}>
      <Alert.Indicator />
      <Alert.Content><Alert.Description>{m.error ? m.error.message : ok}</Alert.Description></Alert.Content>
    </Alert>
  );
}
