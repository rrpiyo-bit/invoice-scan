import { NextRequest, NextResponse } from 'next/server';
import { listInvoices, listIssuers, insertInvoice } from '@/lib/db';

const MAX_FIELD_LENGTH = 500;
const MAX_ITEMS = 100;

function sanitizeString(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, MAX_FIELD_LENGTH);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const issuer   = searchParams.get('issuer')   ?? undefined;
  const dateFrom = searchParams.get('dateFrom') ?? undefined;
  const dateTo   = searchParams.get('dateTo')   ?? undefined;
  const issuersOnly = searchParams.get('issuers') === '1';

  if (issuersOnly) {
    return NextResponse.json(listIssuers());
  }

  const invoices = listInvoices({ issuer, dateFrom, dateTo });
  return NextResponse.json(invoices);
}

export async function POST(req: NextRequest) {
  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > 1024 * 1024) {
    return NextResponse.json({ error: 'TOO_LARGE' }, { status: 413 });
  }

  try {
    const body = await req.json() as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length > MAX_ITEMS) {
      return NextResponse.json({ error: 'TOO_MANY_ITEMS' }, { status: 400 });
    }

    const sanitized = {
      company_id: sanitizeString(body.company_id) || 'default',
      issuer:     sanitizeString(body.issuer),
      recipient:  sanitizeString(body.recipient),
      date:       sanitizeString(body.date),
      due_date:   sanitizeString(body.due_date),
      invoice_no: sanitizeString(body.invoice_no),
      subtotal:   sanitizeString(body.subtotal),
      tax:        sanitizeString(body.tax),
      total:      sanitizeString(body.total),
      note:       sanitizeString(body.note),
      items: rawItems.slice(0, MAX_ITEMS).map((item: unknown) => {
        const it = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
        return {
          name:   sanitizeString(it.name),
          qty:    sanitizeString(it.qty),
          unit:   sanitizeString(it.unit),
          price:  sanitizeString(it.price),
          amount: sanitizeString(it.amount),
        };
      }),
      saved_at: typeof body.saved_at === 'string'
        ? sanitizeString(body.saved_at)
        : new Date().toISOString(),
    };

    const id = insertInvoice(sanitized);
    return NextResponse.json({ id });
  } catch {
    return NextResponse.json({ error: 'UNKNOWN' }, { status: 500 });
  }
}
