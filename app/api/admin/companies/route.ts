import { NextRequest, NextResponse } from 'next/server';
import { listCompanies, insertCompany } from '@/lib/db';
import fs from 'fs';
import path from 'path';

// 管理者トークンをsecrets.jsonから取得
function getAdminToken(): string {
  const candidates = [
    path.join(process.cwd(), '..', 'secrets.json'),
    path.join(process.cwd(), 'secrets.json'),
  ];
  for (const p of candidates) {
    try {
      const json = JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, string>;
      if (json.ADMIN_TOKEN) return json.ADMIN_TOKEN;
    } catch { /* skip */ }
  }
  return '';
}

function checkAdmin(req: NextRequest): boolean {
  const token = req.headers.get('x-admin-token') ?? '';
  const adminToken = getAdminToken();
  // ADMIN_TOKENが未設定の場合、開発環境のみ許可（本番では必ずトークンが必要）
  if (!adminToken) return process.env.NODE_ENV === 'development';
  return token === adminToken;
}

// 全会社の使用状況一覧
export async function GET(req: NextRequest) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  const companies = listCompanies();
  return NextResponse.json(companies);
}

// 新規会社追加
export async function POST(req: NextRequest) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  const body = await req.json() as {
    id?: string;
    name?: string;
    monthly_limit?: number;
  };
  if (!body.id || !body.name) {
    return NextResponse.json({ error: 'id と name は必須です' }, { status: 400 });
  }
  insertCompany({
    id: body.id,
    name: body.name,
    monthly_limit: body.monthly_limit ?? 1000,
    active: 1,
  });
  return NextResponse.json({ status: 'created' });
}
