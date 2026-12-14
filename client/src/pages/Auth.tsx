import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/utils';
import { toast } from "sonner";

type Errors = { name?: string; password?: string; confirmPassword?: string };

type AuthProps = {
  connectWebSocket: (isNewPlayer?: boolean) => void;
};

export function Auth({ connectWebSocket }: AuthProps) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  const isLogin = activeTab === 'login';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const found: Errors = {};
    if (!name.trim()) found.name = 'Please enter your name';
    if (!password.trim()) found.password = 'Please enter a password';
    else if (!isLogin && password !== confirmPassword) found.confirmPassword = 'Passwords do not match';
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
      else if (response.status === 409) setErrors({ name: data.message }); // Name vergeben
      else setErrors({ password: data.message });
    } catch (error) {
      console.error('Login or registration failed:', error);
      toast('Server is not reachable');
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-sidebar p-4">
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
              {tab === 'login' ? 'Log in' : 'Sign up'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label="Name"
            autoComplete="username"
            value={name}
            error={errors.name}
            onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: undefined }); }}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={password}
            error={errors.password}
            onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); }}
          />
          {!isLogin && (
            <TextField
              label="Repeat password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              error={errors.confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setErrors({ ...errors, confirmPassword: undefined }); }}
            />
          )}
          <Button type="submit" size="lg" className="mt-1">{isLogin ? 'Log in' : 'Create account'}</Button>
        </form>
      </div>
    </div>
  );
}
