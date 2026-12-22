import React, { useState } from 'react';
import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Avatar } from '@/components/Avatar';
import { setLanguage, tServer, useLanguage, useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type FieldError = { key?: TranslationKey; code?: string; params?: Record<string, unknown>; fallback?: string };
type Errors = { name?: FieldError; password?: FieldError; confirmPassword?: FieldError };

type AuthProps = {
  connectWebSocket: (isNewPlayer?: boolean) => void;
};

export function Auth({ connectWebSocket }: AuthProps) {
  const t = useT();
  const lang = useLanguage();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  const isLogin = activeTab === 'login';
  const resolveErr = (err?: FieldError) => (!err ? undefined : err.key ? t(err.key) : tServer(err.code, err.params, err.fallback, lang));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const found: Errors = {};
    if (!name.trim()) found.name = { key: 'auth.errName' };
    if (!password.trim()) found.password = { key: 'auth.errPassword' };
    else if (!isLogin && password !== confirmPassword) found.confirmPassword = { key: 'auth.errMismatch' };
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // Der Server setzt die Tokens als HttpOnly-Cookies, Scripte sehen sie nie
    try {
      const response = await fetch(isLogin ? '/login' : '/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), password: password.trim() }),
      });
      const data = await response.json();
      if (response.ok) connectWebSocket(!isLogin);
      else if (response.status === 409) setErrors({ name: { code: data.code, params: data.params, fallback: data.message } }); // Name vergeben
      else setErrors({ password: { code: data.code, params: data.params, fallback: data.message } });
    } catch (error) {
      console.error('Login or registration failed:', error);
      toast(t('auth.serverUnreachable'));
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center gap-8 bg-sidebar p-4">
      <div className="absolute top-4 right-4 flex items-center gap-1 rounded-lg bg-card p-1 shadow-sm">
        <Globe className="mx-1.5 size-4 text-muted-foreground" aria-hidden />
        {(['de', 'en'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLanguage(code)}
            aria-pressed={lang === code}
            className={cn(
              'rounded-md px-2 py-1 text-xs font-bold uppercase transition',
              lang === code ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {code}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center gap-4">
        <div className="flex -space-x-3">
          {['oni', 'cat', 'skull', 'wizard', 'ghost'].map((avatar) => (
            <Avatar key={avatar} avatar={avatar} name={avatar} className="size-14 rounded-full ring-4 ring-sidebar" />
          ))}
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">Web Lobby</h1>
      </div>

      <div className="w-full max-w-sm rounded-xl bg-card p-6 shadow-2xl">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-input p-1">
          {(['login', 'register'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => { setActiveTab(tab); setErrors({}); }}
              aria-pressed={activeTab === tab}
              className={cn(
                'rounded-md py-2 text-sm font-semibold text-muted-foreground transition hover:text-foreground',
                activeTab === tab && 'bg-accent text-foreground',
              )}
            >
              {tab === 'login' ? t('auth.login') : t('auth.signup')}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label={t('auth.name')}
            autoComplete="username"
            value={name}
            error={resolveErr(errors.name)}
            onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: undefined }); }}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={password}
            error={resolveErr(errors.password)}
            onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); }}
          />
          {!isLogin && (
            <TextField
              label={t('auth.repeatPassword')}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              error={resolveErr(errors.confirmPassword)}
              onChange={(e) => { setConfirmPassword(e.target.value); setErrors({ ...errors, confirmPassword: undefined }); }}
            />
          )}
          <Button type="submit" size="lg" className="mt-1">{isLogin ? t('auth.login') : t('auth.createAccount')}</Button>
        </form>
      </div>
    </div>
  );
}
