import { NextResponse } from 'next/server';
import { messages, type MessageKey } from './i18n/messages';

// Route errors carry a stable code for the console to translate and English text
// for other API clients and logs.
export function badRequest(code: string, key: MessageKey) {
  return NextResponse.json(
    { code, error: messages.en[key] },
    { status: 400, headers: { 'Cache-Control': 'no-store' } },
  );
}
