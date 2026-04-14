'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // デモ：認証なしで遷移
    await new Promise((r) => setTimeout(r, 800));
    router.push('/');
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{ background: 'var(--bg)' }}>

      <div className="w-full max-w-sm flex flex-col gap-8">

        {/* ロゴ */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'var(--accent)' }}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect x="4" y="2" width="18" height="22" rx="2.5" stroke="white" strokeWidth="2"/>
              <line x1="8" y1="9" x2="18" y2="9" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
              <line x1="8" y1="14" x2="18" y2="14" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
              <line x1="8" y1="19" x2="13" y2="19" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
              <circle cx="24" cy="24" r="7" fill="white"/>
              <path d="M24 20v8M20 24h8" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>InvoiceScan</h1>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              請求書・領収書 AI読み取りサービス
            </p>
          </div>
        </div>

        {/* フォーム */}
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>

            {/* メール */}
            <div className="flex flex-col gap-1 px-4 py-3"
              style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
              <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                メールアドレス
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@company.com"
                autoComplete="email"
                className="text-sm outline-none bg-transparent"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>

            {/* パスワード */}
            <div className="flex items-end gap-2 px-4 py-3" style={{ background: 'var(--surface)' }}>
              <div className="flex-1 flex flex-col gap-1">
                <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  パスワード
                </label>
                <input
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="text-sm outline-none bg-transparent"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
              <button type="button" onClick={() => setShow((s) => !s)}
                className="text-xs pb-0.5 flex-shrink-0"
                style={{ color: 'var(--accent)' }}>
                {show ? '隠す' : '表示'}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading}
            className="w-full py-3.5 rounded-xl font-semibold text-sm text-white transition-all active:scale-[0.98] disabled:opacity-70"
            style={{ background: 'var(--accent)' }}>
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ログイン中...
              </span>
            ) : 'ログイン'}
          </button>
        </form>

        {/* フッター */}
        <p className="text-center text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          ご利用にはアカウントが必要です。<br />
          担当者までお問い合わせください。
        </p>

      </div>
    </main>
  );
}
