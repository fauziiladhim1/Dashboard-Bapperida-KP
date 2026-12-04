import { Eye, EyeSlash, Lock, Person, ShieldCheck } from '@gravity-ui/icons';
import { Alert, Button, Form, Input, InputGroup, Label, TextField } from '@heroui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Panel } from '@/components/common/Panel';
import { PasswordRules } from '@/features/auth/AuthPage';
import { useMe } from '@/hooks/use-auth';
import { endpoints } from '@/lib/api';
import { useT } from '@/lib/prefs';
import type { User } from '@/lib/types';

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
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <Panel title={t('acc.profile')} subtitle={t('acc.profileSub')} icon={Person}>
        {/* Identitas akun di atas form: siapa yang sedang diubah terlihat sebelum mengetik. */}
        <div className="flex items-center gap-3 rounded-xl bg-default/50 p-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-accent font-medium text-accent-foreground">{initials}</span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium text-heading">{me.name}</span>
            <span className="truncate text-xs text-muted">{me.email} · {t(`role.${me.role}`)}</span>
          </span>
        </div>
        <Form onSubmit={onProfile} className="flex flex-col gap-4">
          <Field name="name" label={t('auth.name')} defaultValue={me.name} required minLength={3} autoComplete="name" />
          <Status m={save} ok={t('acc.saved')} />
          <div className="flex justify-end border-t border-separator pt-4">
            <Button type="submit" isDisabled={save.isPending}>{t('common.save')}</Button>
          </div>
        </Form>
      </Panel>

      <Panel title={t('acc.password')} subtitle={t('acc.passwordSub')} icon={Lock}>
        <Form onSubmit={onPassword} className="flex flex-col gap-4">
          <Field name="currentPassword" type="password" label={t('acc.current')} required autoComplete="current-password" />
          <div className="flex flex-col gap-2">
            <Field name="newPassword" type="password" label={t('acc.new')} required minLength={12} autoComplete="new-password" onChange={setNext} />
            <PasswordRules value={next} />
          </div>
          <Field name="confirm" type="password" label={t('acc.confirm')} required minLength={12} autoComplete="new-password" />
          <Status m={pass} ok={t('acc.passwordSaved')} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator pt-4">
            <p className="flex items-center gap-1.5 text-xs text-muted"><ShieldCheck className="size-3.5 shrink-0" aria-hidden />{t('acc.passwordNote')}</p>
            <Button type="submit" isDisabled={pass.isPending}>{t('acc.password')}</Button>
          </div>
        </Form>
      </Panel>
    </div>
  );
}

type FieldProps = { name: string; label: string; type?: string; required?: boolean; minLength?: number; defaultValue?: string; autoComplete?: string; onChange?: (v: string) => void };

/** Isian teks; tipe password diberi tombol mata agar pengguna bisa melihat yang sedang diketik (hash tidak bisa dibaca). */
function Field({ name, label, type = 'text', required, minLength, defaultValue, onChange, ...input }: FieldProps) {
  const t = useT();
  const [show, setShow] = useState(false);
  const secret = type === 'password';
  return (
    <TextField name={name} type={secret && show ? 'text' : type} isRequired={required} minLength={minLength} defaultValue={defaultValue} onChange={onChange} className="flex flex-col gap-2">
      <Label>{label}</Label>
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
