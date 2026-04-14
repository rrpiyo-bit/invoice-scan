import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'invoices.db');

function getDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);

  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id  TEXT NOT NULL DEFAULT 'default',
      issuer      TEXT NOT NULL DEFAULT '',
      recipient   TEXT NOT NULL DEFAULT '',
      date        TEXT NOT NULL DEFAULT '',
      due_date    TEXT NOT NULL DEFAULT '',
      invoice_no  TEXT NOT NULL DEFAULT '',
      subtotal    TEXT NOT NULL DEFAULT '',
      tax         TEXT NOT NULL DEFAULT '',
      total       TEXT NOT NULL DEFAULT '',
      items_json  TEXT NOT NULL DEFAULT '[]',
      note        TEXT NOT NULL DEFAULT '',
      saved_at    TEXT NOT NULL
    )
  `);

  // 既存テーブルにcompany_idカラムがない場合は追加
  const cols = (db.prepare("PRAGMA table_info(invoices)").all() as { name: string }[]).map(c => c.name);
  if (!cols.includes('company_id')) {
    db.exec("ALTER TABLE invoices ADD COLUMN company_id TEXT NOT NULL DEFAULT 'default'");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      monthly_limit INTEGER NOT NULL DEFAULT 1000,
      active        INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS usage_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id    TEXT NOT NULL,
      year_month    TEXT NOT NULL,
      count         INTEGER NOT NULL DEFAULT 0,
      UNIQUE(company_id, year_month)
    )
  `);

  // デフォルト会社（デモ用）を初期データとして挿入
  db.prepare(`
    INSERT OR IGNORE INTO companies (id, name, monthly_limit, active, created_at)
    VALUES ('default', 'デモ会社', 1000, 1, ?)
  `).run(new Date().toISOString());

  return db;
}

// ── 会社管理 ──────────────────────────────────────────────────────

export interface Company {
  id: string;
  name: string;
  monthly_limit: number;
  active: number;
  created_at: string;
}

export interface UsageSummary extends Company {
  current_usage: number;
}

export function listCompanies(): UsageSummary[] {
  const db = getDb();
  const ym = currentYearMonth();
  const rows = db.prepare(`
    SELECT c.*, COALESCE(u.count, 0) as current_usage
    FROM companies c
    LEFT JOIN usage_log u ON c.id = u.company_id AND u.year_month = ?
    ORDER BY c.created_at DESC
  `).all(ym) as UsageSummary[];
  return rows;
}

export function getCompany(id: string): Company | undefined {
  const db = getDb();
  return db.prepare('SELECT * FROM companies WHERE id = ?').get(id) as Company | undefined;
}

export function insertCompany(company: Omit<Company, 'created_at'>): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO companies (id, name, monthly_limit, active, created_at)
    VALUES (@id, @name, @monthly_limit, @active, @created_at)
  `).run({ ...company, created_at: new Date().toISOString() });
}

export function updateCompany(id: string, data: Partial<Pick<Company, 'name' | 'monthly_limit' | 'active'>>): void {
  const db = getDb();
  const fields = Object.keys(data).map(k => `${k} = @${k}`).join(', ');
  db.prepare(`UPDATE companies SET ${fields} WHERE id = @id`).run({ ...data, id });
}

// ── 使用回数管理 ─────────────────────────────────────────────────

function currentYearMonth(): string {
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find(p => p.type === 'year')?.value ?? '';
  const month = parts.find(p => p.type === 'month')?.value ?? '';
  return `${year}-${month}`;
}

export function getCurrentUsage(companyId: string): number {
  const db = getDb();
  const ym = currentYearMonth();
  const row = db.prepare('SELECT count FROM usage_log WHERE company_id = ? AND year_month = ?')
    .get(companyId, ym) as { count: number } | undefined;
  return row?.count ?? 0;
}

export function incrementUsage(companyId: string): number {
  const db = getDb();
  const ym = currentYearMonth();
  db.prepare(`
    INSERT INTO usage_log (company_id, year_month, count)
    VALUES (?, ?, 1)
    ON CONFLICT(company_id, year_month) DO UPDATE SET count = count + 1
  `).run(companyId, ym);
  const row = db.prepare('SELECT count FROM usage_log WHERE company_id = ? AND year_month = ?')
    .get(companyId, ym) as { count: number };
  return row.count;
}

// 上限チェック（超えていたらfalse）
export function checkUsageLimit(companyId: string): { allowed: boolean; current: number; limit: number } {
  const db = getDb();
  const company = getCompany(companyId);
  if (!company) return { allowed: false, current: 0, limit: 0 };
  if (!company.active) return { allowed: false, current: 0, limit: company.monthly_limit };
  const current = getCurrentUsage(companyId);
  return { allowed: current < company.monthly_limit, current, limit: company.monthly_limit };
}

// ── 請求書 ────────────────────────────────────────────────────────

export interface InvoiceItem {
  name: string;
  qty: string;
  unit: string;
  price: string;
  amount: string;
}

export interface Invoice {
  id?: number;
  company_id?: string;
  issuer: string;
  recipient: string;
  date: string;
  due_date: string;
  invoice_no: string;
  subtotal: string;
  tax: string;
  total: string;
  items: InvoiceItem[];
  note: string;
  saved_at: string;
}

export interface InvoiceFilter {
  companyId?: string;
  issuer?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function listInvoices(filter: InvoiceFilter = {}): Invoice[] {
  const db = getDb();
  const { companyId = 'default', issuer, dateFrom, dateTo } = filter;

  const conditions: string[] = ['company_id = @companyId'];
  const params: Record<string, string> = { companyId };

  if (issuer) { conditions.push('issuer = @issuer'); params.issuer = issuer; }
  if (dateFrom) { conditions.push("saved_at >= @dateFrom"); params.dateFrom = dateFrom; }
  if (dateTo) { conditions.push("saved_at <= @dateTo"); params.dateTo = dateTo + 'T23:59:59'; }

  const rows = db.prepare(
    `SELECT * FROM invoices WHERE ${conditions.join(' AND ')} ORDER BY id DESC`
  ).all(params) as Record<string, unknown>[];

  return rows.map((row) => ({
    ...row,
    items: JSON.parse(row.items_json as string ?? '[]'),
  })) as Invoice[];
}

export function listIssuers(companyId = 'default'): string[] {
  const db = getDb();
  const rows = db.prepare(
    "SELECT DISTINCT issuer FROM invoices WHERE company_id = ? AND issuer != '' ORDER BY issuer"
  ).all(companyId) as { issuer: string }[];
  return rows.map(r => r.issuer);
}

export function insertInvoice(inv: Omit<Invoice, 'id'>): number {
  const db = getDb();
  const result = db.prepare(`
    INSERT INTO invoices (company_id, issuer, recipient, date, due_date, invoice_no,
      subtotal, tax, total, items_json, note, saved_at)
    VALUES (@company_id, @issuer, @recipient, @date, @due_date, @invoice_no,
      @subtotal, @tax, @total, @items_json, @note, @saved_at)
  `).run({
    ...inv,
    company_id: inv.company_id ?? 'default',
    items_json: JSON.stringify(inv.items ?? []),
  });
  return result.lastInsertRowid as number;
}

export function deleteInvoice(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
}

export function updateInvoice(id: number, inv: Partial<Invoice>): void {
  const db = getDb();
  const fields = Object.keys(inv)
    .filter((k) => k !== 'id' && k !== 'items' && k !== 'company_id')
    .map((k) => `${k} = @${k}`)
    .join(', ');
  const params: Record<string, unknown> = { id, ...inv };
  if (inv.items !== undefined) {
    params['items_json'] = JSON.stringify(inv.items);
  }
  db.prepare(
    `UPDATE invoices SET ${fields}${inv.items !== undefined ? ', items_json = @items_json' : ''} WHERE id = @id`
  ).run(params);
}
