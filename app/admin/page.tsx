'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

interface UsageSummary {
  id: string;
  name: string;
  monthly_limit: number;
  active: number;
  created_at: string;
  current_usage: number;
}

export default function AdminPage() {
  const [companies, setCompanies] = useState<UsageSummary[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newLimit, setNewLimit] = useState('1000');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/companies');
    if (res.ok) setCompanies(await res.json() as UsageSummary[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleActive = async (id: string, current: number) => {
    await fetch(`/api/admin/companies/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: current ? 0 : 1 }),
    });
    load();
  };

  const addCompany = async () => {
    if (!newId.trim() || !newName.trim()) return;
    await fetch('/api/admin/companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: newId.trim(), name: newName.trim(), monthly_limit: Number(newLimit) }),
    });
    setNewId(''); setNewName(''); setNewLimit('1000'); setShowAdd(false);
    load();
  };

  const usagePercent = (c: UsageSummary) => Math.min(100, Math.round(c.current_usage / c.monthly_limit * 100));

  return (
    <main className="min-h-screen flex flex-col max-w-2xl mx-auto" style={{ background: 'var(--bg)' }}>
      <header style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
        className="flex items-center justify-between px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <Link href="/" className="w-8 h-8 flex items-center justify-center" style={{ color: 'var(--text-secondary)' }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </Link>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>管理画面</span>
        </div>
        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg text-white"
          style={{ background: 'var(--accent)' }}>
          + 会社を追加
        </button>
      </header>

      <div className="p-4 flex flex-col gap-3">
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {new Date().getFullYear()}年{new Date().getMonth() + 1}月の使用状況
        </p>

        {companies.map((c) => (
          <div key={c.id} className="rounded-xl p-4 flex flex-col gap-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)', opacity: c.active ? 1 : 0.5 }}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{c.name}</p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>ID: {c.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                  style={c.active
                    ? { background: 'var(--success-light)', color: 'var(--success)' }
                    : { background: 'var(--danger-light)', color: 'var(--danger)' }}>
                  {c.active ? '有効' : '停止中'}
                </span>
                <button onClick={() => toggleActive(c.id, c.active)}
                  className="text-xs px-2 py-0.5 rounded-lg"
                  style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                  {c.active ? '停止' : '再開'}
                </button>
              </div>
            </div>

            {/* 使用回数バー */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                <span>今月の読み取り回数</span>
                <span className="font-semibold">
                  {c.current_usage} / {c.monthly_limit} 回
                  <span className="ml-1" style={{ color: usagePercent(c) >= 90 ? 'var(--danger)' : 'var(--text-muted)' }}>
                    ({usagePercent(c)}%)
                  </span>
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
                <div className="h-full rounded-full transition-all"
                  style={{
                    width: `${usagePercent(c)}%`,
                    background: usagePercent(c) >= 90 ? 'var(--danger)' : usagePercent(c) >= 70 ? 'var(--warn)' : 'var(--accent)',
                  }} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 会社追加モーダル */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end" style={{ background: 'rgba(0,0,0,0.4)' }}
          onClick={() => setShowAdd(false)}>
          <div className="w-full max-w-2xl mx-auto rounded-t-2xl p-5 flex flex-col gap-4"
            style={{ background: 'var(--surface)' }}
            onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-base" style={{ color: 'var(--text-primary)' }}>新規会社を追加</h3>

            {[
              { label: '会社ID（英数字）', value: newId, set: setNewId, placeholder: 'example-corp' },
              { label: '会社名', value: newName, set: setNewName, placeholder: '株式会社〇〇' },
              { label: '月間上限回数', value: newLimit, set: setNewLimit, placeholder: '1000' },
            ].map(({ label, value, set, placeholder }) => (
              <div key={label} className="flex flex-col gap-1">
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{label}</label>
                <input value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder}
                  className="px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-primary)' }} />
              </div>
            ))}

            <div className="flex gap-3">
              <button onClick={() => setShowAdd(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                キャンセル
              </button>
              <button onClick={addCompany}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white"
                style={{ background: 'var(--accent)' }}>
                追加する
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
