'use client';

import { useState } from 'react';
import { useAuth } from './AuthProvider';

type AuthMode = 'login' | 'signup' | 'reset';

export function AuthScreen() {
  const { configured, signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>();
  const [errorMessage, setErrorMessage] = useState<string>();

  const title = mode === 'login' ? 'ログイン' : mode === 'signup' ? '新規登録' : 'パスワード再設定';

  const submit = async () => {
    setLoading(true);
    setMessage(undefined);
    setErrorMessage(undefined);

    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else if (mode === 'signup') {
        await signUp(email, password);
        setMessage('確認メールが送信されました。メール内のリンクから登録を完了してください。');
      } else {
        await resetPassword(email);
        setMessage('パスワード再設定メールを送信しました。');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '認証処理に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8f8] px-4 py-10 text-slate-950">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="mb-6">
          <img src="/logo.svg" alt="LTC Manager" className="h-12 w-auto" />
          <h1 className="mt-4 text-xl font-semibold text-slate-950">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            LTC Managerはログイン後に利用できます。設定と月次データはユーザーごとに保存されます。
          </p>
        </div>

        {!configured ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            Supabase環境変数が未設定です。`.env.local` またはVercel環境変数に
            `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定してください。
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">
              メールアドレス
              <input
                type="email"
                value={email}
                autoComplete="email"
                className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            {mode !== 'reset' ? (
              <label className="block text-sm font-medium text-slate-700">
                パスワード
                <input
                  type="password"
                  value={password}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            ) : null}

            {message ? <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div> : null}
            {errorMessage ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</div> : null}

            <button
              type="button"
              className="w-full rounded-md bg-slate-950 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={loading || !email || (mode !== 'reset' && !password)}
              onClick={submit}
            >
              {loading ? '処理中...' : title}
            </button>

            <div className="flex flex-wrap justify-center gap-3 text-xs font-medium">
              <button type="button" className="text-brand-700 hover:text-brand-800" onClick={() => setMode('login')}>
                ログイン
              </button>
              <button type="button" className="text-brand-700 hover:text-brand-800" onClick={() => setMode('signup')}>
                新規登録
              </button>
              <button type="button" className="text-brand-700 hover:text-brand-800" onClick={() => setMode('reset')}>
                パスワード再設定
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
