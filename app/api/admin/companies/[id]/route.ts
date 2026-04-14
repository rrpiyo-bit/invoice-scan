import { NextRequest, NextResponse } from 'next/server';
import { updateCompany } from '@/lib/db';
import fs from 'fs';
import path from 'path';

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

// 会社情報更新（active: 0で利用停止、1で再開）
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  const { id } = await params;
  const body = await req.json() as {
    name?: string;
    monthly_limit?: number;
    active?: number;
  };
  updateCompany(id, body);
  return NextResponse.json({ status: 'updated' });
}
