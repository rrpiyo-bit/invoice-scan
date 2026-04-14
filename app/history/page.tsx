'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import type { Invoice, InvoiceData } from '@/types/invoice';
import EditForm from '@/components/EditForm';

function exportCSV(invoices: Invoice[], label = '') {
  const BOM = '\uFEFF';
  const header = ['ID', '発行者', '宛先', '発行日', '支払期限', '請求書番号', '小計', '消費税', '合計', '備考', '保存日時'];
  const rows = invoices.map((inv) =>
    [inv.id, inv.issuer, inv.recipient, inv.date, inv.due_date,
      inv.invoice_no, inv.subtotal, inv.tax, inv.total, inv.note, inv.saved_at]
      .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
  );
  const csv = BOM + [header.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `invoices${label ? '_' + label : ''}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function HistoryPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [issuers, setIssuers] = useState<string[]>([]);
  const [issuer, setIssuer] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState(false);
  const [editSaved, setEditSaved] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (issuer) params.set('issuer', issuer);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    const res = await fetch(`/api/invoices?${params}`);
    setInvoices(await res.json() as Invoice[]);
  }, [issuer, dateFrom, dateTo]);

  const loadIssuers = useCallback(async () => {
    const res = await fetch('/api/invoices?issuers=1');
    setIssuers(await res.json() as string[]);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadIssuers(); }, [loadIssuers]);

  const handleDelete = async (id: number) => {
    if (!confirm('この履歴を削除しますか？')) return;
    await fetch(`/api/invoices/${id}`, { method: 'DELETE' });
    setSelected(null);
    load(); loadIssuers();
  };

  const handleEdit = async (data: InvoiceData) => {
    if (!selected?.id) return;
    await fetch(`/api/invoices/${selected.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    setEditSaved(true);
    load();
    setSelected({ ...selected, ...data });
  };

  const csvLabel = [
    issuer || '',
    dateFrom && dateTo ? `${dateFrom}_${dateTo}` : dateFrom || dateTo || '',
  ].filter(Boolean).join('_');

  const inputStyle = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    color: 'var(--text-primary)',
  };

  return (
    <main className="min-h-screen flex flex-col max-w-md mx-auto" style={{ background: 'var(--bg)' }}>

      <header style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
        className="flex items-center justify-between px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <Link href="/" className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ color: 'var(--text-secondary)' }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </Link>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>履歴</span>
        </div>
        {invoices.length > 0 && (
          <button onClick={() => exportCSV(invoices, csvLabel)}
            className="flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg text-white"
            style={{ background: 'var(--accent)' }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 1v8M4 6l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M1 10v1.5A1.5 1.5 0 002.5 13h9a1.5 1.5 0 001.5-1.5V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            CSV出力（{invoices.length}件）
          </button>
        )}
      </header>

      {/* フィルター */}
      <div className="px-4 py-3 flex flex-col gap-2">

        {/* 発行者プルダウン */}
        <div className="relative">
          <select value={issuer} onChange={(e) => setIssuer(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl text-sm outline-none appearance-none pr-8"
            style={inputStyle}>
            <option value="">すべての発行者</option>
            {issuers.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <svg className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 4l4 4 4-4" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        {/* 期間指定 */}
        <div className="flex gap-2 items-center">
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
            className="flex-1 px-3 py-2.5 rounded-xl text-sm outline-none"
            style={inputStyle} />
          <span className="text-xs flex-shrink-0" style={{ color: 'var(--text-muted)' }}>〜</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
            className="flex-1 px-3 py-2.5 rounded-xl text-sm outline-none"
            style={inputStyle} />
          {(issuer || dateFrom || dateTo) && (
            <button onClick={() => { setIssuer(''); setDateFrom(''); setDateTo(''); }}
              className="flex-shrink-0 px-2.5 py-2 rounded-lg text-xs font-medium"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              クリア
            </button>
          )}
        </div>
      </div>

      {/* 一覧 */}
      {invoices.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3" style={{ color: 'var(--text-muted)' }}>
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <rect x="8" y="6" width="20" height="26" rx="2.5" stroke="currentColor" strokeWidth="1.8"/>
            <line x1="13" y1="14" x2="23" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            <line x1="13" y1="19" x2="23" y2="19" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            <line x1="13" y1="24" x2="18" y2="24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          </svg>
          <p className="text-sm">該当する履歴がありません</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 pb-6 flex flex-col gap-2 pt-1">
          {invoices.map((inv) => (
            <button key={inv.id} onClick={() => { setSelected(inv); setEditing(false); setEditSaved(false); }}
              className="w-full rounded-xl p-4 text-left transition-all active:scale-[0.99]"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                    {inv.issuer || '（発行者不明）'}
                  </p>
                  <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                    {[inv.recipient, inv.date].filter(Boolean).join(' · ') || '情報なし'}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-semibold text-sm" style={{ color: 'var(--accent)' }}>{inv.total || '—'}</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{inv.saved_at.slice(0, 10)}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* 詳細モーダル */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end" style={{ background: 'rgba(0,0,0,0.4)' }}
          onClick={() => setSelected(null)}>
          <div className="w-full max-w-md mx-auto rounded-t-2xl max-h-[88vh] overflow-y-auto"
            style={{ background: 'var(--surface)' }}
            onClick={(e) => e.stopPropagation()}>

            {/* モーダルヘッダー */}
            <div className="flex items-center justify-between px-5 py-4 sticky top-0 z-10"
              style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-base" style={{ color: 'var(--text-primary)' }}>
                  {selected.issuer || '詳細'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => { setEditing((e) => !e); setEditSaved(false); }}
                  className="text-xs font-medium px-2.5 py-1 rounded-lg"
                  style={editing
                    ? { background: 'var(--accent-light)', color: 'var(--accent)' }
                    : { border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                  {editing ? '編集中' : '編集'}
                </button>
                <button onClick={() => setSelected(null)}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>
            </div>

            {editing ? (
              /* 編集フォーム */
              <EditForm invoice={selected} onSave={handleEdit} onRetake={() => setEditing(false)} saved={editSaved} />
            ) : (
              /* 詳細表示 */
              <>
                <div className="px-5 py-4 flex flex-col gap-2.5">
                  {([
                    ['発行者', selected.issuer],
                    ['宛先', selected.recipient],
                    ['発行日', selected.date],
                    ['支払期限', selected.due_date],
                    ['請求書番号', selected.invoice_no],
                    ['小計', selected.subtotal],
                    ['消費税', selected.tax],
                    ['合計', selected.total],
                    ['備考', selected.note],
                  ] as [string, string][]).filter(([, v]) => v).map(([label, value]) => (
                    <div key={label} className="flex gap-3 text-sm">
                      <span className="w-24 flex-shrink-0" style={{ color: 'var(--text-muted)' }}>{label}</span>
                      <span style={{ color: 'var(--text-primary)' }}>{value}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3 px-5 pb-6">
                  <button onClick={() => handleDelete(selected.id!)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                    style={{ border: '1px solid #FECACA', color: 'var(--danger)', background: 'var(--danger-light)' }}>
                    削除
                  </button>
                  <button onClick={() => exportCSV([selected])}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white"
                    style={{ background: 'var(--accent)' }}>
                    CSV出力
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
