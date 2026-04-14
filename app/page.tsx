'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import EditForm from '@/components/EditForm';
import type { InvoiceData, AnalyzeResponse } from '@/types/invoice';

type Step = 'idle' | 'camera' | 'preview' | 'analyzing' | 'result' | 'error';

const ERROR_MESSAGES: Record<string, string> = {
  API_KEY_MISSING:  'APIキーが設定されていません。\n右上の設定からGemini APIキーを入力してください。',
  RATE_LIMIT:       'API使用制限に達しました。\nしばらく待ってから再試行してください。',
  SERVER_ERROR:     'Geminiサーバーが混雑しています。\n少し待ってから再試行してください。',
  IMAGE_UNREADABLE: '画像を読み取れませんでした。\n以下を確認してください：\n・明るい場所で撮影する\n・書類全体が枠内に収まっているか\n・真上から撮影する\n・ピントが合っているか',
  PARSE_ERROR:      '読み取り結果の解析に失敗しました。\n再試行してください。',
  CAMERA_DENIED:    'カメラへのアクセスが拒否されました。\nブラウザの設定でカメラを許可してください。',
  USAGE_LIMIT:      '今月の読み取り回数の上限に達しました。\nご契約のプランをご確認ください。',
  UNKNOWN:          '予期しないエラーが発生しました。\n再試行してください。',
};

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('idle');
  const [capturedImage, setCapturedImage] = useState<string>('');
  const [invoices, setInvoices] = useState<InvoiceData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [savedSet, setSavedSet] = useState<Set<number>>(new Set());
  const [errorCode, setErrorCode] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const applyStream = useCallback(async (facing: 'environment' | 'user') => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    // exactで指定することでブラウザが無視できないようにする
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { exact: facing } },
    }).catch(() =>
      // exactが失敗した場合（PCなど）はフォールバック
      navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } })
    );
    streamRef.current = stream;
    if (videoRef.current) videoRef.current.srcObject = stream;
    setFacingMode(facing);
  }, []);

  const startCamera = useCallback(async (facing: 'environment' | 'user' = 'environment') => {
    try {
      await applyStream(facing);
      setStep('camera');
    } catch {
      setErrorCode('CAMERA_DENIED');
      setStep('error');
    }
  }, [applyStream]);

  const flipCamera = useCallback(async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    try {
      await applyStream(next);
      // stepはcameraのまま — setStep不要
    } catch {
      setErrorCode('CAMERA_DENIED');
      setStep('error');
    }
  }, [facingMode, applyStream]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.9));
    stopCamera();
    setStep('preview');
  }, [stopCamera]);

  const analyze = useCallback(async () => {
    setStep('analyzing');
    setSavedSet(new Set());
    setCurrentIndex(0);
    const base64 = capturedImage.replace(/^data:image\/\w+;base64,/, '');
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, mimeType: 'image/jpeg' }),
      });
      const data = await res.json() as AnalyzeResponse;
      if (!res.ok || data.error) { setErrorCode(data.error ?? 'UNKNOWN'); setStep('error'); return; }
      setInvoices(data.invoices);
      setStep('result');
    } catch {
      setErrorCode('UNKNOWN');
      setStep('error');
    }
  }, [capturedImage]);

  const saveOne = useCallback(async (index: number, data: InvoiceData) => {
    await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    setSavedSet((prev) => new Set(prev).add(index));
  }, []);

  const saveAll = useCallback(async () => {
    for (let i = 0; i < invoices.length; i++) {
      if (!savedSet.has(i)) {
        await fetch('/api/invoices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(invoices[i]),
        });
        setSavedSet((prev) => new Set(prev).add(i));
      }
    }
  }, [invoices, savedSet]);

  const pickFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setCapturedImage(e.target?.result as string);
      setStep('preview');
    };
    reader.readAsDataURL(file);
  }, []);

  // ドラッグ&ドロップ対応（idle画面）
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) pickFile(file);
  }, [pickFile]);

  // クリップボード貼り付け対応
  useEffect(() => {
    const handler = (e: ClipboardEvent) => {
      if (step !== 'idle') return;
      const file = Array.from(e.clipboardData?.files ?? []).find(f => f.type.startsWith('image/'));
      if (file) pickFile(file);
    };
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [step, pickFile]);

  const reset = useCallback(() => {
    setCapturedImage(''); setInvoices([]); setCurrentIndex(0);
    setErrorCode(''); setSavedSet(new Set());
    stopCamera(); setStep('idle');
  }, [stopCamera]);

  return (
    <main className="min-h-screen flex flex-col max-w-md mx-auto" style={{ background: 'var(--bg)' }}>

      {/* ヘッダー */}
      <header style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
        className="flex items-center justify-between px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center gap-2.5">
          {/* SVGロゴ */}
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'var(--accent)' }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <rect x="2" y="1" width="11" height="14" rx="1.5" stroke="white" strokeWidth="1.5"/>
              <line x1="5" y1="5.5" x2="10" y2="5.5" stroke="white" strokeWidth="1.2" strokeLinecap="round"/>
              <line x1="5" y1="8.5" x2="10" y2="8.5" stroke="white" strokeWidth="1.2" strokeLinecap="round"/>
              <line x1="5" y1="11.5" x2="8" y2="11.5" stroke="white" strokeWidth="1.2" strokeLinecap="round"/>
              <circle cx="14" cy="13" r="3" fill="white"/>
              <line x1="14" y1="11.5" x2="14" y2="14.5" stroke="var(--accent)" strokeWidth="1.2" strokeLinecap="round"/>
              <line x1="12.5" y1="13" x2="15.5" y2="13" stroke="var(--accent)" strokeWidth="1.2" strokeLinecap="round"/>
            </svg>
          </div>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>InvoiceScan</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/history" className="text-sm font-medium transition-colors"
            style={{ color: 'var(--text-secondary)' }}>履歴</Link>
        </div>
      </header>

      {/* 待機画面 */}
      {step === 'idle' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-8 p-8"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}>
          <div className="flex flex-col items-center gap-4">
            {/* メインイラスト */}
            <div className="w-20 h-20 rounded-2xl flex items-center justify-center"
              style={{ background: 'var(--accent-light)' }}>
              <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
                <rect x="6" y="4" width="22" height="28" rx="2.5" stroke="var(--accent)" strokeWidth="2"/>
                <line x1="11" y1="12" x2="23" y2="12" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round"/>
                <line x1="11" y1="17" x2="23" y2="17" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round"/>
                <line x1="11" y1="22" x2="18" y2="22" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round"/>
                <rect x="22" y="22" width="16" height="16" rx="8" fill="var(--accent)"/>
                <path d="M30 26v8M26 30h8" stroke="white" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <div className="text-center">
              <h2 className="text-lg font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                請求書・領収書を読み取る
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                カメラで撮影するだけで<br />項目・金額を自動で読み取ります
              </p>
            </div>
          </div>

          <div className="w-full flex flex-col gap-3">
            <button onClick={() => startCamera('environment')}
              className="w-full py-3.5 rounded-xl font-semibold text-sm text-white transition-all active:scale-[0.98]"
              style={{ background: 'var(--accent)' }}>
              カメラを起動する
            </button>
            <button onClick={() => fileInputRef.current?.click()}
              className="w-full py-3.5 rounded-xl font-semibold text-sm transition-all active:scale-[0.98]"
              style={{ border: '1.5px solid var(--accent)', color: 'var(--accent)', background: 'var(--accent-light)' }}>
              画像を選択する
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); e.target.value = ''; }} />
          </div>

          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            画像をここにドロップ・貼り付けも可
          </p>

          <Link href="/history" className="text-sm transition-colors"
            style={{ color: 'var(--text-muted)' }}>
            過去の履歴を見る →
          </Link>
        </div>
      )}

      {/* カメラ */}
      {step === 'camera' && (
        <div className="flex-1 flex flex-col bg-black">
          <div className="relative flex-1 min-h-[65vh]">
            <video ref={videoRef} autoPlay playsInline
              className="w-full h-full object-cover"
              onLoadedMetadata={() => videoRef.current?.play()} />
            {/* ガイド枠 */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative" style={{ width: '82%', aspectRatio: '1/1.4' }}>
                {/* 四隅のマーカー */}
                {[
                  'top-0 left-0 border-t-2 border-l-2',
                  'top-0 right-0 border-t-2 border-r-2',
                  'bottom-0 left-0 border-b-2 border-l-2',
                  'bottom-0 right-0 border-b-2 border-r-2',
                ].map((cls, i) => (
                  <div key={i} className={`absolute w-6 h-6 border-white ${cls}`} />
                ))}
                <p className="text-white/60 text-xs text-center mt-3">書類を枠内に合わせてください</p>
              </div>
            </div>
            <button onClick={reset}
              className="absolute top-4 left-4 w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.5)' }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M10 3L5 8l5 5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {/* カメラ切り替えボタン */}
            <button onClick={flipCamera}
              className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.5)' }}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M2 9a7 7 0 0 1 7-7 7 7 0 0 1 5 2.1" stroke="white" strokeWidth="1.6" strokeLinecap="round"/>
                <path d="M16 9a7 7 0 0 1-7 7 7 7 0 0 1-5-2.1" stroke="white" strokeWidth="1.6" strokeLinecap="round"/>
                <path d="M12.5 2l1.5 2.1-2.1.9" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M5.5 16l-1.5-2.1 2.1-.9" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
          <div className="flex justify-center items-center py-8 bg-black">
            <button onClick={capture}
              className="w-16 h-16 rounded-full border-4 flex items-center justify-center active:scale-90 transition-transform"
              style={{ background: 'white', borderColor: 'rgba(255,255,255,0.5)' }}>
              <div className="w-10 h-10 rounded-full" style={{ background: 'var(--accent)' }} />
            </button>
          </div>
        </div>
      )}

      {/* プレビュー */}
      {step === 'preview' && (
        <div className="flex-1 flex flex-col">
          <div className="relative flex-1 bg-black min-h-[65vh]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={capturedImage} alt="撮影画像" className="w-full h-full object-contain" />
            <button onClick={reset}
              className="absolute top-4 left-4 w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.5)' }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M10 3L5 8l5 5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
          <div className="flex gap-3 p-4" style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }}>
            <button onClick={reset}
              className="flex-1 py-3 rounded-xl text-sm font-medium transition-all active:scale-[0.98]"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              撮り直す
            </button>
            <button onClick={analyze}
              className="flex-1 py-3 rounded-xl text-sm font-semibold text-white transition-all active:scale-[0.98]"
              style={{ background: 'var(--accent)' }}>
              この写真で読み取る
            </button>
          </div>
        </div>
      )}

      {/* 解析中 */}
      {step === 'analyzing' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-5">
          <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }} />
          <div className="text-center">
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>読み取り中...</p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Gemini AIが解析しています</p>
          </div>
        </div>
      )}

      {/* 結果・編集（複数枚スワイプ対応） */}
      {step === 'result' && invoices.length > 0 && (
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* サムネイル + ナビゲーションヘッダー */}
          <div className="relative bg-black" style={{ height: '72px' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={capturedImage} alt="撮影画像" className="w-full h-full object-cover opacity-40" />
            <div className="absolute inset-0 flex items-center justify-between px-3">
              <button onClick={reset}
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(0,0,0,0.5)' }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M10 3L5 8l5 5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>

              {/* ページネーション */}
              {invoices.length > 1 && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    disabled={currentIndex === 0}
                    className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30"
                    style={{ background: 'rgba(0,0,0,0.5)' }}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path d="M7 2L3 6l4 4" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>
                  <span className="text-white text-xs font-semibold px-2 py-1 rounded-full"
                    style={{ background: 'rgba(0,0,0,0.6)' }}>
                    {currentIndex + 1} / {invoices.length}
                  </span>
                  <button onClick={() => setCurrentIndex((i) => Math.min(invoices.length - 1, i + 1))}
                    disabled={currentIndex === invoices.length - 1}
                    className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30"
                    style={{ background: 'rgba(0,0,0,0.5)' }}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path d="M5 2l4 4-4 4" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>
                </div>
              )}

              {/* 全件保存ボタン（複数枚のみ表示） */}
              {invoices.length > 1 && (
                <button onClick={saveAll}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg text-white"
                  style={{ background: savedSet.size === invoices.length ? 'rgba(16,185,129,0.8)' : 'rgba(26,115,232,0.85)' }}>
                  {savedSet.size === invoices.length ? '✓ 全保存済' : `全て保存`}
                </button>
              )}
            </div>
          </div>

          {/* ドットインジケーター */}
          {invoices.length > 1 && (
            <div className="flex justify-center gap-1.5 py-2" style={{ background: 'var(--bg)' }}>
              {invoices.map((_, i) => (
                <button key={i} onClick={() => setCurrentIndex(i)}
                  className="rounded-full transition-all"
                  style={{
                    width: i === currentIndex ? '20px' : '6px',
                    height: '6px',
                    background: savedSet.has(i)
                      ? 'var(--success)'
                      : i === currentIndex
                        ? 'var(--accent)'
                        : 'var(--border)',
                  }} />
              ))}
            </div>
          )}

          {/* カードスクロールエリア */}
          <div className="flex-1 overflow-y-auto">
            <EditForm
              key={currentIndex}
              invoice={invoices[currentIndex]}
              onSave={(data) => saveOne(currentIndex, data)}
              onRetake={reset}
              saved={savedSet.has(currentIndex)}
            />
          </div>
        </div>
      )}

      {/* エラー */}
      {step === 'error' && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-5">
          <div className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{ background: 'var(--warn-light)' }}>
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <path d="M14 3L26 24H2L14 3z" stroke="var(--warn)" strokeWidth="2" strokeLinejoin="round"/>
              <line x1="14" y1="11" x2="14" y2="17" stroke="var(--warn)" strokeWidth="2" strokeLinecap="round"/>
              <circle cx="14" cy="20.5" r="1" fill="var(--warn)"/>
            </svg>
          </div>
          <div className="text-center">
            <h2 className="font-semibold text-base mb-1" style={{ color: 'var(--text-primary)' }}>
              読み取りできませんでした
            </h2>
          </div>
          <div className="w-full rounded-xl p-4" style={{ background: 'var(--warn-light)', border: '1px solid #FDE68A' }}>
            <p className="text-sm whitespace-pre-line leading-relaxed" style={{ color: '#92400E' }}>
              {ERROR_MESSAGES[errorCode] ?? ERROR_MESSAGES.UNKNOWN}
            </p>
          </div>
          <div className="flex gap-3 w-full">
            <button onClick={reset}
              className="flex-1 py-3 rounded-xl text-sm font-medium"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              最初に戻る
            </button>
            {errorCode !== 'API_KEY_MISSING' && errorCode !== 'CAMERA_DENIED' && (
              <button onClick={analyze}
                className="flex-1 py-3 rounded-xl text-sm font-semibold text-white"
                style={{ background: 'var(--accent)' }}>
                再試行
              </button>
            )}
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </main>
  );
}
