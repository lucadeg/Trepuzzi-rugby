// Riceve gli eventi Stripe, verifica la firma e aggiorna ordini, vendite e abbonamenti.
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt   (vedi docs/payments-setup.md)
import { verifyStripeSignature, processEvent } from '../../../backend/payments-core.mjs';

const env = (k: string) => Deno.env.get(k) ?? '';
const SB = env('SUPABASE_URL'), SERVICE = env('SUPABASE_SERVICE_ROLE_KEY'), SECRET = env('STRIPE_WEBHOOK_SECRET');
const rest = (path: string, init: RequestInit = {}) => fetch(SB + '/rest/v1/' + path, { ...init, headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE, 'Content-Type': 'application/json', ...(init.headers || {}) } });
const ok = async (r: Response) => { if (!r.ok) throw new Error('db ' + r.status); return r; };

const db = {
  async setOrderPaid(id: string, p: any) {
    const r = await ok(await rest(`shop_orders?id=eq.${encodeURIComponent(id)}&status=eq.pending`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'paid', paid_at: new Date().toISOString(), provider_payment_id: p.provider_payment_id, email: p.email || undefined }) }));
    return (await r.json())?.[0] ?? null;
  },
  async insertSales(rows: unknown[]) { await ok(await rest('sales?on_conflict=provider_ref', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) })); },
  async upsertMembership(m: any) { await ok(await rest('memberships?on_conflict=provider_subscription_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(m) })); },
  async updateMembership(sub: string, patch: unknown) { await ok(await rest(`memberships?provider_subscription_id=eq.${encodeURIComponent(sub)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) })); },
  async findOrderByPaymentIntent(pi: string) { const r = await ok(await rest(`shop_orders?provider_payment_id=eq.${encodeURIComponent(pi)}&select=*`)); return (await r.json())?.[0] ?? null; },
  async setOrderRefunded(id: string) { const r = await ok(await rest(`shop_orders?id=eq.${encodeURIComponent(id)}&status=eq.paid`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'refunded' }) })); return ((await r.json()) ?? []).length === 1; }
};

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get('stripe-signature') || '', SECRET)) return new Response('bad signature', { status: 400 });
  try { const out = await processEvent(JSON.parse(payload), db); return new Response(out, { status: 200 }); }
  catch { return new Response('retry', { status: 500 }); } // Stripe ritenta: le operazioni sono idempotenti
});
