'use client';

import { useState } from 'react';
import type { InvoiceData, InvoiceItem, Confidence } from '@/types/invoice';

interface Props {
  invoice: InvoiceData;
  onSave: (data: InvoiceData) => Promise<void>;
  onRetake: () => void;
  saved: boolean;
}

const emptyItem = (): InvoiceItem => ({ name: '', qty: '', unit: '', price: '', amount: '' });

// required: 空欄で赤表示, recommended: 空欄でオレンジ表示, confidence=low: 黄色表示
function Field({ label, value, onChange, placeholder, half, required, recommended, confidence }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  half?: boolean;
  required?: boolean;       // 必須級：発行者・合計金額・日付
  recommended?: boolean;    // あると望ましい：小計・消費税・請求書番号
  confidence?: Confidence;  // Geminiの読み取り信頼度
}) {
  const isEmpty = value.trim() === '';
  const isLowConf = confidence === 'low' && !isEmpty;

  // 優先度: 必須空欄 > 推奨空欄 > 信頼度低 > 通常
  const style = (() => {
    if (isEmpty && required) return {
      background: '#FEF2F2',
      border: '1.5px solid #FCA5A5',
      color: '#991B1B',
    };
    if (isEmpty && recommended) return {
      background: '#FFF7ED',
      border: '1.5px solid #FDBA74',
      color: '#9A3412',
    };
    if (isLowConf) return {
      background: '#FFFBEB',
      border: '1.5px solid #FCD34D',
      color: '#92400E',
    };
    return {
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      color: 'var(--text-primary)',
    };
  })();

  const badge = (() => {
    if (isEmpty && required) return { text: '要入力', color: '#DC2626', bg: '#FEE2E2' };
    if (isEmpty && recommended) return { text: '要確認', color: '#EA580C', bg: '#FFEDD5' };
    if (isLowConf) return { text: '要確認', color: '#B45309', bg: '#FEF3C7' };
    return null;
  })();

  return (
    <div className={`flex flex-col gap-1 ${half ? 'flex-1' : ''}`}>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{label}</label>
        {badge && (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
            style={{ color: badge.color, background: badge.bg }}>
            {badge.text}
          </span>
        )}
      </div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? '未入力'}
        className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-all"
        style={style}
      />
    </div>
  );
}

export default function EditForm({ invoice, onSave, onRetake, saved }: Props) {
  const [data, setData] = useState<InvoiceData>({
    ...invoice,
    items: invoice.items?.length ? invoice.items : [emptyItem()],
  });
  const [saving, setSaving] = useState(false);

  const set = (key: keyof Omit<InvoiceData, 'items'>, value: string) =>
    setData((d) => ({ ...d, [key]: value }));

  const setItem = (i: number, key: keyof InvoiceItem, value: string) =>
    setData((d) => {
      const items = [...d.items];
      items[i] = { ...items[i], [key]: value };
      return { ...d, items };
    });

  const addItem = () => setData((d) => ({ ...d, items: [...d.items, emptyItem()] }));
  const removeItem = (i: number) => setData((d) => ({ ...d, items: d.items.filter((_, idx) => idx !== i) }));

  const handleSave = async () => {
    setSaving(true);
    await onSave(data);
    setSaving(false);
  };

  return (
    <div className="p-4 flex flex-col gap-5">

      {/* 基本情報 */}
      <section className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>基本情報</h3>
        <Field label="発行者" value={data.issuer} onChange={(v) => set('issuer', v)}
          required confidence={data.issuer_confidence} />
        <Field label="宛先" value={data.recipient} onChange={(v) => set('recipient', v)} />
        <div className="flex gap-2">
          <Field label="発行日" value={data.date} onChange={(v) => set('date', v)} placeholder="例: 2025-01-01" half
            required confidence={data.date_confidence} />
          <Field label="支払期限" value={data.due_date} onChange={(v) => set('due_date', v)} placeholder="例: 2025-02-01" half />
        </div>
        <Field label="請求書番号" value={data.invoice_no} onChange={(v) => set('invoice_no', v)} placeholder="例: INV-001"
          recommended confidence={data.invoice_no_confidence} />
      </section>

      {/* 明細 */}
      <section className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between px-4 py-2.5"
          style={{ background: '#F9FAFB', borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>明細</h3>
          <button onClick={addItem}
            className="text-xs font-semibold flex items-center gap-1 transition-colors"
            style={{ color: 'var(--accent)' }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
            行を追加
          </button>
        </div>

        <div className="divide-y" style={{ background: 'var(--surface)' }}>
          {data.items.map((item, i) => (
            <div key={i} className="p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>明細 {i + 1}</span>
                {data.items.length > 1 && (
                  <button onClick={() => removeItem(i)}
                    className="text-xs transition-colors" style={{ color: 'var(--danger)' }}>
                    削除
                  </button>
                )}
              </div>
              <Field label="品目" value={item.name} onChange={(v) => setItem(i, 'name', v)} />
              <div className="flex gap-2">
                <Field label="数量" value={item.qty} onChange={(v) => setItem(i, 'qty', v)} half />
                <Field label="単位" value={item.unit} onChange={(v) => setItem(i, 'unit', v)} half />
              </div>
              <div className="flex gap-2">
                <Field label="単価" value={item.price} onChange={(v) => setItem(i, 'price', v)} half />
                <Field label="金額" value={item.amount} onChange={(v) => setItem(i, 'amount', v)} half />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 合計 */}
      <section className="rounded-xl p-4 flex flex-col gap-3"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>金額</h3>
        <div className="flex gap-2">
          <Field label="小計" value={data.subtotal} onChange={(v) => set('subtotal', v)} half
            recommended confidence={data.subtotal_confidence} />
          <Field label="消費税" value={data.tax} onChange={(v) => set('tax', v)} half
            recommended confidence={data.tax_confidence} />
        </div>
        <Field label="合計金額" value={data.total} onChange={(v) => set('total', v)}
          required confidence={data.total_confidence} />
        <Field label="備考" value={data.note} onChange={(v) => set('note', v)} placeholder="なし" />
      </section>

      {/* ボタン */}
      <div className="flex gap-3">
        <button onClick={onRetake}
          className="flex-1 py-3 rounded-xl text-sm font-medium transition-all active:scale-[0.98]"
          style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
          撮り直す
        </button>
        {saved ? (
          <div className="flex-1 py-3 rounded-xl text-sm font-semibold text-center"
            style={{ background: 'var(--success-light)', color: 'var(--success)', border: '1px solid #6EE7B7' }}>
            ✓ 保存済み
          </div>
        ) : (
          <button onClick={handleSave} disabled={saving}
            className="flex-1 py-3 rounded-xl text-sm font-semibold text-white transition-all active:scale-[0.98] disabled:opacity-50"
            style={{ background: 'var(--accent)' }}>
            {saving ? '保存中...' : '保存する'}
          </button>
        )}
      </div>

      {/* 保存後のメイン画面への導線 */}
      {saved && (
        <button onClick={onRetake}
          className="w-full py-3 rounded-xl text-sm font-semibold mb-2 transition-all active:scale-[0.98]"
          style={{ background: 'var(--accent)', color: 'white' }}>
          メイン画面に戻る
        </button>
      )}
    </div>
  );
}
