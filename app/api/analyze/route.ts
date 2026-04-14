import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { insertInvoice, checkUsageLimit, incrementUsage, type Invoice } from '@/lib/db';
import fs from 'fs';
import path from 'path';

function loadApiKey(): string {
  // 1. 環境変数
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  // 2. プロジェクトルートの親ディレクトリにある secrets.json
  const candidates = [
    path.join(process.cwd(), '..', 'secrets.json'),
    path.join(process.cwd(), 'secrets.json'),
  ];
  for (const p of candidates) {
    try {
      const json = JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, string>;
      if (json.GEMINI_API_KEY) return json.GEMINI_API_KEY;
    } catch {
      // ファイルがなければ次を試す
    }
  }
  return '';
}

// ── レート制限（IPごとに1分間10リクエストまで） ──────────────────
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
}

// ── 許可するMIMEタイプ ───────────────────────────────────────────
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

// ── Base64サイズ上限（10MB相当） ─────────────────────────────────
const MAX_BASE64_LENGTH = 10 * 1024 * 1024 * (4 / 3);

// ── デモ用発行者マスタ（領収書・請求書の発行元となる取引先） ────────
// 本番では DB の suppliers テーブルから動的に取得する
// ※宛先（自社名）は毎回同じため補正不要。発行者名の誤読補正が主目的。
const DEMO_SUPPLIERS = [
  '株式会社アカウンタックス',
  'Funaokayama-Cafe',
  '株式会社企業ナビ',
  '〇〇株式会社',
  '株式会社大阪',
  '株式会社美文字',
];

const PROMPT = `
あなたは請求書・領収書のOCR専門AIです。
画像に含まれる領収書・請求書を全て読み取り、JSON配列形式のみで返してください。
1枚だけの場合も必ず配列（要素1件）で返してください。
手書き文字も可能な限り読み取ってください。
値が読み取れない場合は空文字列にしてください。
金額はカンマ・円記号を含めてそのまま返してください。
会社名の「（株）」「㈱」は必ず「株式会社」に展開してください。
日付（date・due_date）はISO 8601形式（YYYY-MM-DD）に変換してください。和暦（令和・平成等）も西暦に変換してください。読み取れない場合は空文字列にしてください。

【登録済み発行者リスト】
issuer（発行者名）を読み取る際、以下のリストに似た名前があれば正式名称に補正してください。
手書きの誤読・汚れによる文字化けも考慮し、音の近さや文字の形の類似で判断してください。
リストにない名前はそのまま読み取った文字を返してください。

${DEMO_SUPPLIERS.join('\n')}

[
  {
    "issuer": "請求元（発行者）の会社名または氏名",
    "issuer_confidence": "high または low（手書き・汚れ等で読み取りに自信がない場合は low）",
    "recipient": "請求先（宛先）の会社名または氏名",
    "date": "請求日（YYYY-MM-DD形式）",
    "date_confidence": "high または low",
    "due_date": "支払期限（YYYY-MM-DD形式）",
    "invoice_no": "請求書番号・伝票番号",
    "invoice_no_confidence": "high または low",
    "subtotal": "小計",
    "subtotal_confidence": "high または low",
    "tax": "消費税額",
    "tax_confidence": "high または low",
    "total": "合計金額",
    "total_confidence": "high または low",
    "items": [
      { "name": "品目・摘要", "qty": "数量", "unit": "単位", "price": "単価", "amount": "金額" }
    ],
    "note": "備考・その他の記載事項"
  }
]

JSONのみ返し、前後に余分なテキストや\`\`\`は不要です。
`;

export async function POST(req: NextRequest) {
  // ── レート制限チェック ──────────────────────────────────────────
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? req.headers.get('x-real-ip')
    ?? 'unknown';
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'RATE_LIMIT' }, { status: 429 });
  }

  // ── リクエストサイズチェック（15MB上限） ────────────────────────
  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > 15 * 1024 * 1024) {
    return NextResponse.json({ error: 'IMAGE_TOO_LARGE' }, { status: 413 });
  }

  try {
    const body = await req.json() as {
      image?: unknown;
      mimeType?: unknown;
      save?: unknown;
      companyId?: unknown;
    };

    // ── APIキーはサーバー側で取得（クライアントからは受け取らない） ──
    const { image, mimeType, save } = body;
    // companyIdはクライアントから受け取らず固定（将来はセッションから取得）
    const companyId = 'default';
    const apiKey = loadApiKey();

    if (!apiKey) {
      return NextResponse.json({ error: 'INTERNAL_SERVER_ERROR' }, { status: 500 });
    }

    // ── 使用回数チェック ───────────────────────────────────────────
    const usage = checkUsageLimit(companyId);
    if (!usage.allowed) {
      return NextResponse.json({
        error: 'USAGE_LIMIT',
        current: usage.current,
        limit: usage.limit,
      }, { status: 429 });
    }

    if (typeof image !== 'string' || image.length === 0) {
      return NextResponse.json({ error: 'UNKNOWN' }, { status: 400 });
    }

    if (image.length > MAX_BASE64_LENGTH) {
      return NextResponse.json({ error: 'IMAGE_TOO_LARGE' }, { status: 413 });
    }

    // Base64文字のみ許可（プロンプトインジェクション対策）
    if (!/^[A-Za-z0-9+/=]+$/.test(image)) {
      return NextResponse.json({ error: 'UNKNOWN' }, { status: 400 });
    }

    if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ error: 'UNKNOWN' }, { status: 400 });
    }

    // ── Gemini API呼び出し ─────────────────────────────────────────
    const genAI = new GoogleGenerativeAI(apiKey.trim());
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const result = await model.generateContent([
      PROMPT,
      { inlineData: { data: image, mimeType } },
    ]);

    const text = result.response.text();
    const cleaned = text.replace(/```[a-z]*/g, '').replace(/```/g, '').trim();

    // 配列として取り出す
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart === -1 || arrEnd === -1) {
      return NextResponse.json({ error: 'PARSE_ERROR' }, { status: 422 });
    }

    const parsed = JSON.parse(cleaned.substring(arrStart, arrEnd + 1)) as Omit<Invoice, 'id' | 'saved_at'>[];

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return NextResponse.json({ error: 'IMAGE_UNREADABLE' }, { status: 422 });
    }

    // 全件が空の場合は読み取り失敗とみなす
    const hasContent = parsed.some(
      (p) => p.issuer || p.total || p.date || (p.items && p.items.length > 0)
    );
    if (!hasContent) {
      return NextResponse.json({ error: 'IMAGE_UNREADABLE' }, { status: 422 });
    }

    // ── 読み取り成功時にカウントアップ（枚数分） ─────────────────
    const newCount = incrementUsage(companyId);

    if (save === true) {
      for (const inv of parsed) {
        insertInvoice({ ...inv, company_id: companyId, saved_at: new Date().toISOString() });
      }
    }

    return NextResponse.json({ invoices: parsed, _usage: { current: newCount, limit: usage.limit } });

  } catch (e: unknown) {
    const msg = String(e).toLowerCase();
    if (msg.includes('429') || msg.includes('quota') || msg.includes('rate')) {
      return NextResponse.json({ error: 'RATE_LIMIT' }, { status: 429 });
    }
    if (msg.includes('503') || msg.includes('502')) {
      return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 503 });
    }
    // エラー詳細を外部に漏らさない
    return NextResponse.json({ error: 'UNKNOWN' }, { status: 500 });
  }
}
