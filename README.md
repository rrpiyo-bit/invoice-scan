# InvoiceScan — 請求書・領収書 AI読み取りアプリ

カメラで撮影するだけで請求書・領収書の項目・金額・日付を自動読み取りし、SQLiteに保存・CSV出力できるWebアプリ。  
Next.js + Gemini AI + better-sqlite3 構成。PWA対応でスマホのホーム画面にインストール可能。

## なぜ作ったか

経理担当者が紙の領収書を手入力している現場を見て、
「これはAIで完全になくせる」と思い個人開発しました。

スマホで撮影するだけ、アプリインストール不要（PWA）、
Excelで文字化けしないCSV出力まで、
実際の業務フローに組み込めることを最優先に設計しています。
---

## 技術スタック

| 項目 | 内容 |
|------|------|
| フレームワーク | Next.js 16 (App Router) |
| 言語 | TypeScript |
| スタイル | Tailwind CSS |
| DB | SQLite (better-sqlite3) |
| AI | Google Gemini 2.5 Flash |
| 対応端末 | Android / iPhone / PC ブラウザ |

---

## セットアップ

### 1. 依存パッケージのインストール

```cmd
cd web_app
npm install
```

### 2. APIキーの設定

`camera/secrets.json`（プロジェクトルートの親フォルダ）を作成：

```json
{
  "GEMINI_API_KEY": "AIza..."
}
```

このファイルは `.gitignore` に追加すること。APIキーは絶対にコードや画面に表示しない。

### 3. 開発サーバー起動

**PC ブラウザで確認する場合：**
```cmd
npm run dev
```

**スマホで確認する場合（USB接続）：**
```cmd
# ターミナル1: サーバー起動
npm run dev:lan

# ターミナル2: adb reverse（別のコマンドプロンプトで）
"C:\Users\antop\AppData\Local\Android\Sdk\platform-tools\adb.exe" reverse tcp:3000 tcp:3000
```
スマホのChromeで `http://localhost:3000` にアクセス。

---

## 画面構成

| 画面 | URL | 内容 |
|------|-----|------|
| ログイン | `/login` | ログイン画面（デモ：認証なし） |
| メイン | `/` | カメラ撮影・画像選択・AI読み取り・編集・保存 |
| 履歴 | `/history` | 絞り込み・CSV出力・編集・削除 |
| 管理 | `/admin` | 会社ごとの使用回数管理・停止/再開 |

---

## ファイル構成

```
web_app/
├── app/
│   ├── page.tsx              # メイン画面（カメラ撮影・画像選択〜保存）
│   ├── login/page.tsx        # ログイン画面
│   ├── history/page.tsx      # 履歴一覧・絞り込み・CSV出力・編集
│   ├── admin/page.tsx        # 管理画面（使用回数・停止/再開）
│   └── api/
│       ├── analyze/route.ts  # Gemini API呼び出し・使用回数チェック
│       ├── invoices/         # CRUD API・絞り込み・発行者一覧
│       └── admin/companies/  # 会社管理API
├── components/
│   └── EditForm.tsx          # 読み取り結果編集フォーム（新規・編集共用）
├── lib/
│   └── db.ts                 # SQLite操作
├── types/
│   └── invoice.ts            # 型定義
└── data/
    └── invoices.db           # SQLiteDB（自動生成、gitignore済み）
```

---

## 読み取り方法

### カメラ撮影
「カメラを起動する」ボタンでデバイスのカメラを起動し、書類を撮影して読み取る。  
前面/背面カメラの切り替えボタンあり。

### 画像ファイルから読み込む
以下の3つの方法で既存の画像を読み取れる。

| 方法 | 操作 |
|------|------|
| ファイル選択 | 「画像を選択する」ボタン → ギャラリー/フォルダから選択 |
| ドラッグ&ドロップ | 待機画面に画像ファイルをドロップ |
| クリップボード貼り付け | 画像をコピーした状態で `Ctrl+V`（スクショ等） |

対応フォーマット：JPEG / PNG / WebP / HEIC

### 複数枚一括読み取り
**2〜3枚の領収書を並べて1枚の写真に撮る（または画像ファイルにまとめる）と、一括で全枚読み取れる。**

- Geminiが画像内の領収書を自動検出し、件数分の結果を返す
- 確認画面は `← 1/3 →` のスワイプUIで1枚ずつ確認・編集
- 各カード個別に保存、または「全て保存」で一括保存
- ドットインジケーターで保存済み（緑）／未保存（灰）を一目で確認

### 読み取り結果の要確認表示

| 表示 | 意味 |
|------|------|
| 🔴 **要入力**（赤） | 必須フィールド（発行者・日付・合計）が空欄 |
| 🟠 **要確認**（オレンジ） | 推奨フィールド（小計・消費税・請求書番号）が空欄 |
| 🟡 **要確認**（黄） | Geminiが読み取りに自信なし（手書き汚れ等） |

---

## 履歴の絞り込みとCSV出力

### 実装済み機能

履歴画面（`/history`）でフィルターをかけてからCSV出力できる。

**絞り込み条件：**
- **発行者プルダウン** — DBに保存されている発行者名を自動取得して選択肢に表示
- **期間指定** — 開始日〜終了日のカレンダー入力（保存日時ベース）
- 条件を組み合わせて絞り込み可能
- 「クリア」ボタンで全件表示に戻る

**CSV出力：**
- フィルター後の件数を「CSV出力（N件）」として表示
- 出力ファイル名に発行者名・期間が自動で入る
  - 例: `invoices_株式会社○○_2026-01-01_2026-03-31_2026-04-12.csv`
- BOM付きUTF-8のためExcelで文字化けしない

### 内部実装（SQLパターン）

自然言語ではなく、プルダウン・カレンダーの値を直接SQLのWHERE句に変換している。  
LLMを使わないため**速くてコストゼロ**。

```typescript
// lib/db.ts
export function listInvoices(filter: InvoiceFilter = {}): Invoice[] {
  const { issuer, dateFrom, dateTo } = filter;
  const conditions = ['company_id = @companyId'];

  if (issuer)   conditions.push('issuer = @issuer');
  if (dateFrom) conditions.push('saved_at >= @dateFrom');
  if (dateTo)   conditions.push('saved_at <= @dateTo');

  // 条件に応じたSELECT文を動的に生成
  return db.prepare(`SELECT * FROM invoices WHERE ${conditions.join(' AND ')}`).all(params);
}

// 発行者一覧（プルダウンの選択肢）
export function listIssuers(): string[] {
  return db.prepare(
    "SELECT DISTINCT issuer FROM invoices WHERE issuer != '' ORDER BY issuer"
  ).all();
}
```

### 将来実装：LLMによる自然言語検索

「〇月〇日の〇〇株式会社からの領収書出して」と入力するとデータを返す機能。

```
ユーザー入力: 「3月の田中電気工事の請求書出して」
    ↓
Geminiに渡す:「以下の入力をSQLのWHERE句に変換してください: {入力文}」
    ↓
Geminiが生成: WHERE issuer = '田中電気工事株式会社' AND saved_at >= '2026-03-01'
    ↓
SQLite で実行 → 結果を返す
```

取引先マスタと組み合わせると「田中電気」→「田中電気工事株式会社」の補正も同時に行える。

---

## 企業別プロンプトチューニング

`app/api/analyze/route.ts` の `PROMPT` 定数を編集することで、特定業種・企業向けに読み取り精度を上げられる。

### チューニング方法

#### ① 業界用語を追記する

```typescript
const PROMPT = `
あなたは請求書・領収書のOCR専門AIです。
...

【業界情報】
この顧客は受変電設備リース業を営んでいます。
請求書によく登場する用語：
- 受変電設備、変圧器、配電盤、高圧ケーブル
- 保守点検費、リース料、設置工事費
- 金額は数万〜数百万円単位が多い
- 請求書番号は「R-XXXX」形式が多い
`;
```

#### ② Few-shot（正解例）を渡す

過去の読み取り結果を例として与えることで精度が上がる：

```typescript
const PROMPT = `
...

【読み取り例】
例1:
  発行者: 田中電気工事株式会社
  品目: 変圧器定期点検費
  合計: ¥128,000

例2:
  発行者: 山本設備工業
  品目: 受変電設備リース料（月額）
  合計: ¥52,800

上記の例を参考に、次の画像を読み取ってください。
`;
```

#### ③ 取引先マスタをプロンプトに渡す（手書き誤読の補正）

手書き文字の読み取りミスを、登録済み取引先リストと照合して補正できる。  
Geminiは完全一致ではなく「音の近さ・文字の形の類似」で推論するため、  
例えば「ウナリティクスファイメンス」→「アナリティクスファイナンス」のような  
複数文字の誤読も補正できる可能性が高い。

```typescript
// DBから取引先一覧を取得してプロンプトに埋め込む
const suppliers = getSupplierList(); // SQLiteのsuppliersテーブルから取得

const PROMPT = `
...通常のプロンプト...

【登録済み取引先リスト】
${suppliers.join('\n')}

発行者名を読み取る際、上のリストに似た名前があれば正式名称に補正してください。
手書きの誤読・汚れによる文字化けも考慮してください。
`;
```

**取引先数ごとの設計指針：**

| 取引先数 | 推奨方式 | 理由 |
|---------|---------|------|
| 〜500社 | 全件プロンプトに渡す | 最もシンプル、速度・コストも許容範囲 |
| 500〜5000社 | 業種・地域でグループ分けして絞り込んでから渡す | トークン節約 |
| 5000社〜 | DB部分一致で候補を絞ってからGeminiに渡す | コスト・速度の最適化 |

Gemini 2.5 Flashのコンテキストウィンドウは**100万トークン**。  
会社名1件あたり約10〜20トークンのため、理論上は5〜10万社を一度に渡せる。  
現実的なボトルネックはトークン数ではなく**APIコストとレスポンス速度**。  
中小企業の取引先（数百社規模）であれば全件渡しで問題ない。

#### ④ 顧客ごとにプロンプトを切り替える（将来実装）

DBに顧客マスタを持ち、ログイン中の顧客IDに応じてプロンプトを動的に差し替える構成：

```typescript
// 将来実装イメージ
const customerPrompt = await getCustomerPrompt(customerId);
const PROMPT = BASE_PROMPT + customerPrompt;
```

---

## SaaSビジネスモデル設計

### 現在の実装（月額課金・使用回数管理）

| 項目 | 内容 |
|------|------|
| 月額 | 2〜3万円／社（目安） |
| 含むもの | Gemini API費用・サポート・DB管理 |
| 読み取り上限 | 1,000回／月（変更可能） |
| API実費 | 1,000回あたり約200〜500円（Gemini 2.5 Flash） |

**管理画面 `/admin` でできること：**
- 各社の今月の使用回数をバーグラフで確認（70%=黄・90%=赤で警告）
- 会社の追加・停止・再開
- 入金未確認の場合は「停止」ボタン1つでアクセス遮断

**入金管理フロー：**
```
月末：入金確認
  ↓ 未入金
/admin → 該当会社「停止」→ 読み取り時に「上限エラー」表示
  ↓ 入金確認
/admin → 「再開」→ 即座に利用再開
```

---

### 将来実装：Firebase Authentication連携

月額払いの確認後にパスワードを渡し、払わなければログインできなくする仕組み。

#### 設計方針

```
Firebase Auth（ログイン管理）
    ↓
UID を company_id として使用
    ↓
既存の companies テーブルと紐づく
    ↓
active=0 → ログイン後もAPI呼び出しが全拒否
```

#### 実装ステップ

**Step 1: Firebase プロジェクト作成**
- Firebase Console でプロジェクト作成
- Authentication → メール/パスワード認証を有効化

**Step 2: Next.jsにFirebase SDKを追加**
```bash
npm install firebase firebase-admin
```

**Step 3: ログイン画面の追加**
```typescript
// app/login/page.tsx
import { signInWithEmailAndPassword } from 'firebase/auth';
```

**Step 4: APIルートでFirebase IDトークンを検証**
```typescript
// app/api/analyze/route.ts
import { adminAuth } from '@/lib/firebase-admin';

// リクエストヘッダーのIDトークンを検証
const token = req.headers.get('authorization')?.replace('Bearer ', '');
const decoded = await adminAuth.verifyIdToken(token);
const companyId = decoded.uid; // Firebase UIDをそのままcompany_idに使う
```

**Step 5: 入金確認後の操作**
```
入金確認 → /admin で active=1 に変更
未入金   → /admin で active=0 に変更（ログインはできるがAPI呼び出しが全拒否）
新規契約 → Firebase Consoleでアカウント作成 → パスワードを顧客に連絡
           → /admin で会社を追加（IDはFirebase UIDを使用）
```

---

### 将来実装：管理画面からのパスワード管理

Firebase Admin SDKを使うと、Firebase Consoleを開かずに `/admin` だけで完結できる。

#### 実装イメージ

```
/admin → 該当会社 →「パスワードを更新して送信」ボタン
    ↓
Firebase Admin SDK でランダムパスワードを自動生成
    ↓
Firebase Auth のパスワードを更新
    ↓
顧客のメールアドレスに新パスワードを自動送信（SendGrid / nodemailer等）
    ↓
完了（Consoleもメール文面も手動操作不要）
```

#### コードイメージ

```typescript
// app/api/admin/companies/[id]/reset-password/route.ts
import { adminAuth } from '@/lib/firebase-admin';
import { sendMail } from '@/lib/mailer';

export async function POST(req, { params }) {
  const { id } = await params;
  const company = getCompany(id); // DBから会社情報取得

  // ランダムパスワード生成（12文字英数字）
  const newPassword = crypto.randomBytes(6).toString('hex');

  // Firebase Authのパスワードを更新
  await adminAuth.updateUser(company.firebase_uid, { password: newPassword });

  // 顧客にメール送信
  await sendMail({
    to: company.email,
    subject: '【InvoiceScan】今月のログインパスワードをお送りします',
    body: `パスワード: ${newPassword}\nURL: https://your-domain.com`,
  });

  return NextResponse.json({ status: 'sent' });
}
```

#### 運用フロー（実装後）

| タイミング | 操作 | 所要時間 |
|-----------|------|---------|
| 新規契約 | `/admin` で会社追加 → パスワード送信ボタン | 1分 |
| 毎月入金確認後 | `/admin` で `active=1` に変更するだけ | 10秒 |
| 未入金 | `/admin` で `active=0` に変更するだけ | 10秒 |
| パスワード忘れ | `/admin` でパスワード再送信ボタン | 10秒 |

> **注意:** 毎月パスワードを変える必要は実はない。`active` フラグの切り替えだけで
> アクセス制御できるため、パスワードは契約時に1回発行すれば十分。
> 未入金 → `active=0` → アクセス遮断、入金確認 → `active=1` → 即復活。

#### Firebase Authentication を選ぶ理由

| 項目 | 内容 |
|------|------|
| 無料枠 | MAU 10,000ユーザーまで無料 |
| パスワードリセット | メールで自動送信（対応不要） |
| セキュリティ | Googleが管理（自前実装不要） |
| 将来拡張 | Google/LINE/Appleログインも追加可能 |

---

## セキュリティ対応済み項目

- セキュリティヘッダー（CSP・X-Frame-Options等）
- CSPの `unsafe-eval` は開発環境のみ有効（本番では無効）
- APIキーはサーバー側でのみ読み込み（クライアントに渡さない）
- 管理APIの認証バイパスは開発環境のみ許可（本番はADMIN_TOKEN必須）
- companyIdはクライアントから受け取らずサーバー側で固定
- 入力サニタイズ・文字数制限
- レート制限（IPごと1分間10リクエスト）
- リクエストサイズ制限
- Base64バリデーション（プロンプトインジェクション対策）
- `.pem` `.key` `.env` ファイルへのアクセスブロック
- `secrets.json` を `.gitignore` に明示的に追加
- 月次カウントはJST（Asia/Tokyo）基準で計算

---

## パッケージ検証ポリシー

**新しいパッケージ・importを追加する際は、必ず事前にWeb検索で安全性を確認してから使用すること。**

### 確認項目
- npm公式ページ（週間ダウンロード数・更新日・メンテナンス状態）
- GitHubリポジトリ（スター数・最終コミット・issueの状態）
- タイポスクワッティング確認（`sharp` vs `shrp` 等）
- セキュリティアドバイザリ（`npm audit` または Snyk）

### 検証済みパッケージ一覧

| パッケージ | バージョン | 用途 | 確認日 |
|------------|-----------|------|--------|
| next | 16.x | フレームワーク | 公式 Vercel 製品 |
| react / react-dom | 19.x | UI ライブラリ | Meta 製品 |
| typescript | 5.x | 型システム | Microsoft 製品 |
| tailwindcss | 4.x | CSS ユーティリティ | 公式 Tailwind Labs |
| better-sqlite3 | 11.x | SQLite ドライバー | npm 週間 200万+ DL |
| @google/generative-ai | 0.x | Gemini API SDK | Google 公式 |
| sharp | 0.x | 画像処理 | npm 週間 2000万+ DL |

> 今後パッケージを追加した場合はこの表に追記すること。

---

## 今後の実装予定

**認証・課金管理：**
- [ ] Firebase Authentication によるログイン（メール/パスワード）
- [ ] 入金確認後にアカウント有効化・未入金で停止のフロー整備
- [ ] 管理画面 `/admin` へのアクセス制限（ADMIN_TOKEN認証）

**機能拡張：**
- [ ] 画像ストレージ（Google Cloud Storage等）への撮影画像保存
- [ ] 顧客ごとの取引先マスタ・プロンプト自動切り替え
- [ ] RAG：過去の読み取り実績をFew-shotとして動的に追加
- [ ] BigQueryへのデータ連携・集計
- [ ] CSVフォーマットの顧客別カスタマイズ
- [ ] 販売大臣等の会計ソフトへのインポート対応

**インフラ：**
- [ ] Vercel等へのクラウドデプロイ（本番環境）
- [ ] SQLite → PostgreSQL移行（複数サーバー対応時）

---

## 将来実装：画像クラウド保存設計

### 保存フロー

```
撮影（JPEG品質90% = 2〜4MB）
    ↓
Geminiで読み取り ← 高画質のまま送る（精度優先）
    ↓
内容確認・編集
    ↓
「保存する」ボタン
    ↓
サーバー側でsharpを使って圧縮（品質70% = 500KB〜1MB）
    ↓
┌─────────────────────────────────┐
│ Google Cloud Storage に画像保存  │  ← 画像URL発行
│ BigQuery / SQLite にデータ保存   │  ← 画像URLも一緒に保存
└─────────────────────────────────┘
    ↓
いつでもCSV出力・画像参照可能
```

### 画像品質の使い分け

| 用途 | JPEG品質 | 目安サイズ | 理由 |
|------|---------|-----------|------|
| Gemini読み取り | 90%（現状） | 2〜4MB | 圧縮しすぎると手書きが読めなくなる |
| クラウド保存 | 70% | 500KB〜1MB | 後から見返せる品質があればOK |
| サムネイル（一覧表示用） | 40% | 50KB程度 | 表示速度優先 |

### 実装コードイメージ

```typescript
// app/api/invoices/route.ts（保存時に追加）
import sharp from 'sharp'; // すでにインストール済み
import { Storage } from '@google-cloud/storage';

const storage = new Storage();
const bucket = storage.bucket('invoicescan-images');

async function uploadImage(base64: string, companyId: string): Promise<string> {
  // Base64 → Buffer
  const buffer = Buffer.from(base64, 'base64');

  // sharpで圧縮（品質70%・長辺1920px以内にリサイズ）
  const compressed = await sharp(buffer)
    .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 70 })
    .toBuffer();

  // GCSにアップロード
  const filename = `${companyId}/${Date.now()}.jpg`;
  await bucket.file(filename).save(compressed, { contentType: 'image/jpeg' });

  return `https://storage.googleapis.com/invoicescan-images/${filename}`;
}
```

### Google Cloud Storageのコスト目安

| 規模 | 月間枚数 | 保存サイズ | 月額コスト |
|------|---------|-----------|-----------|
| 小規模（1社） | 1,000枚 | 1GB | 約3円 |
| 中規模（10社） | 10,000枚 | 10GB | 約30円 |
| 大規模（100社） | 100,000枚 | 100GB | 約300円 |

ストレージコストはほぼ無視できる水準。実質的なコストはGemini APIのみ。

### DBスキーマへの追加（SQLite → BigQuery移行時）

```sql
ALTER TABLE invoices ADD COLUMN image_url TEXT DEFAULT '';
ALTER TABLE invoices ADD COLUMN thumbnail_url TEXT DEFAULT '';
```

---

## 開発メモ

### スマホでカメラを使うための条件
ブラウザの仕様上、カメラ（getUserMedia）は **HTTPS または localhost** でしか動作しない。
スマホでテストする場合は `adb reverse` を使って localhost として接続するのが最も確実。

### SQLiteのDBパス
`process.cwd()/data/invoices.db` に自動生成される。
`data/` フォルダは `.gitignore` 済み。

### secrets.jsonの場所
サーバー起動ディレクトリ（`web_app/`）の親、または同じディレクトリを自動的に検索する。
環境変数 `GEMINI_API_KEY` が設定されていればそちらを優先する。
