import { NextRequest, NextResponse } from 'next/server';
import { deleteInvoice, updateInvoice } from '@/lib/db';

const MAX_FIELD_LENGTH = 500;
const MAX_ITEMS = 100;

function sanitizeString(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').slice(0, MAX_FIELD_LENGTH);
}

function validateId(id: string): number | null {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const numId = validateId(id);
  if (numId === null) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }
  deleteInvoice(numId);
  return NextResponse.json({ status: 'deleted' });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const numId = validateId(id);
  if (numId === null) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

  try {
    const body = await req.json() as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    const sanitized = {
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
    };

    updateInvoice(numId, sanitized);
    return NextResponse.json({ status: 'updated' });
  } catch {
    return NextResponse.json({ error: 'UNKNOWN' }, { status: 500 });
  }
}
