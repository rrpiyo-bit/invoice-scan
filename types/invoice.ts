export interface InvoiceItem {
  name: string;
  qty: string;
  unit: string;
  price: string;
  amount: string;
}

export type Confidence = 'high' | 'low';

export interface InvoiceData {
  issuer: string;
  recipient: string;
  date: string;
  due_date: string;
  invoice_no: string;
  subtotal: string;
  tax: string;
  total: string;
  note: string;
  items: InvoiceItem[];
  // Geminiによる読み取り信頼度（low = 手書き等で自信なし）
  issuer_confidence?: Confidence;
  date_confidence?: Confidence;
  total_confidence?: Confidence;
  subtotal_confidence?: Confidence;
  tax_confidence?: Confidence;
  invoice_no_confidence?: Confidence;
}

export interface Invoice extends InvoiceData {
  id: number;
  saved_at: string;
}

export interface AnalyzeResponse {
  invoices: InvoiceData[];
  _usage?: { current: number; limit: number };
  error?: string;
}
