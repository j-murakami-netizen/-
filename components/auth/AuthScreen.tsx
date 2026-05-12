'use client';

import { useState } from 'react';
import { useAuth } from './AuthProvider';

type Mode = 'signIn' | 'signUp' | 'reset';

export function AuthScreen() {
  const { configured, signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const title = mode === 'signIn' ? 'ログイン' : mode === 'signUp' ? '新規登録' : 'パスワード再設定';

  const handleSubmit = async () => {
    setMessage('');
    setErrorMessage('');

    if (!email) {
      setErrorMessage('メールアドレスを入力してください。');
      return;
    }
    if (mode !== 'reset' && !password) {
      setErrorMessage('パスワードを入力してください。');
      return;
    }

    try {
      setSubmitting(true);
      if (mode === 'signIn') {
        await signIn(email, password);
      } else if (mode === 'signUp') {
        await signUp(email, password);
        setMessage('登録確認メールを送信しました。メール確認後にログインしてください。');
      } else {
        await resetPassword(email);
        setMessage('パスワード再設定メールを送信しました。');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '認証処理に失敗しました。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand-700">LTC Manager</p>
        <h1 className="mt-3 text-2xl font-semibold text-slate-950">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          ユーザーごとに設定、月次実績、比較分析データをSupabase DBへ保存します。
        </p>

        {!configured ? (
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
            Supabase環境変数が未設定です。`.env.local` またはVercel環境変数に `NEXT_PUBLIC_SUPABASE_URL` と
            `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定してください。
          </div>
        ) : null}

        <div className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            メールアドレス
            <input
              type="email"
              value={email}
              className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          {mode !== 'reset' ? (
            <label className="block text-sm font-medium text-slate-700">
              パスワード
              <input
                type="password"
                value={password}
                className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
          ) : null}

          {message ? <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div> : null}
          {errorMessage ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</div> : null}

          <button
            type="button"
            disabled={!configured || submitting}
            className="w-full rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleSubmit}
          >
            {submitting ? '処理中...' : title}
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          <button type="button" className="font-medium text-brand-700" onClick={() => setMode('signIn')}>
            ログイン
          </button>
          <button type="button" className="font-medium text-brand-700" onClick={() => setMode('signUp')}>
            新規登録
          </button>
          <button type="button" className="font-medium text-brand-700" onClick={() => setMode('reset')}>
            パスワード再設定
          </button>
        </div>
      </section>
    </main>
  );
}
