// Logica pura dei pagamenti: prezzi decisi dal server, IVA, firma webhook, elaborazione eventi Stripe.
// Usata dalle Edge Function (supabase/functions/*) e testata in Node.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { normalizeConfig } from '../shop/garments.mjs';
import { findProduct, unitPriceCents, applyOverrides, KIT_ITEMS } from '../shop/catalog.mjs';

export const VAT_RATE = 22;
export const MIN_TOTAL_CENTS = 50;
export const MAX_TOTAL_CENTS = 500000;
export class PayError extends Error { constructor(code) { super(code); this.code = code; } }

/** Scorpora un importo IVA inclusa. */
export function vatSplit(grossCents, rate = VAT_RATE) {
  const net = Math.round(grossCents * 100 / (100 + rate));
  return { net, vat: grossCents - net, gross: grossCents };
}

/** Prezzi dal catalogo (con override admin) mai dal client. */
export function priceCart(rawItems, overrideRows = []) {
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 20) throw new PayError('cart_size');
  applyOverrides(overrideRows);
  const lines = []; let total = 0;
  for (const raw of rawItems) {
    const cfg = normalizeConfig(raw && typeof raw === 'object' ? raw : {});
    const p = findProduct(cfg.model);
    if (!p || p.hidden) throw new PayError('product_unavailable');
    const unit = unitPriceCents(cfg);
    if (!Number.isInteger(unit) || unit <= 0) throw new PayError('bad_price');
    const bits = [];
    if (cfg.name) bits.push('nome ' + cfg.name);
    if (cfg.number) bits.push('n. ' + cfg.number);
    if (cfg.slogan) bits.push('scritta ' + cfg.slogan);
    if (cfg.ctext) bits.push('testo ' + cfg.ctext);
    if (cfg.logo) bits.push('logo da inviare al club');
    if (p.kit) bits.push('taglie ' + Object.entries(cfg.ksz || {}).map(([k, v]) => k + ' ' + v).join(', '));
    else if (cfg.size) bits.push('taglia ' + cfg.size);
    lines.push({
      id: p.id, name: p.name, qty: cfg.qty, unit_cents: unit, desc: bits.join(' · ').slice(0, 300),
      kind: p.kit ? 'package' : 'product', preorder: Boolean(p.preorder), cfg
    });
    total += unit * cfg.qty;
  }
  if (total < MIN_TOTAL_CENTS || total > MAX_TOTAL_CENTS) throw new PayError('total_range');
  return { lines, total_cents: total };
}

/** Codifica form annidata come richiede l'API Stripe (a[b][0][c]=d). */
export function formEncode(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? formEncode(x, `${key}[${i}]`, out) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(x)}`)));
    else if (typeof v === 'object') formEncode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out;
}
export const formBody = o => formEncode(o).join('&');

export function cartSessionParams({ lines, email, orderId, siteUrl }) {
  return {
    mode: 'payment', locale: 'it', customer_email: email, client_reference_id: orderId,
    success_url: `${siteUrl}/shop/?pagamento=ok&o=${orderId}`, cancel_url: `${siteUrl}/shop/?pagamento=annullato`,
    metadata: { order_id: orderId },
    payment_intent_data: { metadata: { order_id: orderId } },
    line_items: lines.map(l => ({
      quantity: l.qty,
      price_data: { currency: 'eur', unit_amount: l.unit_cents, product_data: { name: l.name.slice(0, 120), ...(l.desc ? { description: l.desc } : {}) } }
    }))
  };
}

export function membershipSessionParams({ plan, userId, email, siteUrl }) {
  const meta = { user_id: userId, plan_id: plan.id };
  return {
    mode: 'subscription', locale: 'it', customer_email: email, client_reference_id: userId,
    success_url: `${siteUrl}/area-riservata/?abbonamento=ok`, cancel_url: `${siteUrl}/area-riservata/?abbonamento=annullato`,
    metadata: meta, subscription_data: { metadata: meta },
    line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: plan.price_cents, recurring: { interval: plan.billing_interval }, product_data: { name: plan.name.slice(0, 120) } } }]
  };
}

/** Verifica la firma Stripe-Signature (HMAC-SHA256, tolleranza 5 minuti). */
export function verifyStripeSignature(payload, header, secret, nowSec = Math.floor(Date.now() / 1000), tolerance = 300) {
  if (typeof payload !== 'string' || typeof header !== 'string' || !secret) return false;
  const parts = header.split(',').map(s => s.trim().split('='));
  const t = Number(parts.find(p => p[0] === 't')?.[1]);
  const sigs = parts.filter(p => p[0] === 'v1').map(p => p[1]);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(nowSec - t) > tolerance) return false;
  const want = createHmac('sha256', secret).update(`${t}.${payload}`).digest();
  return sigs.some(s => { try { const b = Buffer.from(s, 'hex'); return b.length === want.length && timingSafeEqual(b, want); } catch { return false; } });
}

const saleRow = (o, extra) => ({ sold_at: new Date().toISOString(), vat_rate: VAT_RATE, channel: 'online', ...extra });

/**
 * Elabora un evento Stripe già verificato. `db` espone le operazioni server (idempotenti).
 * Restituisce una stringa che descrive cosa è stato fatto (utile per log e test).
 */
export async function processEvent(event, db) {
  const obj = event?.data?.object || {};
  switch (event?.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (obj.mode === 'payment') {
        if (obj.payment_status !== 'paid') return 'waiting-payment';
        const orderId = obj.metadata?.order_id; if (!orderId) return 'no-order';
        const order = await db.setOrderPaid(orderId, { provider_payment_id: obj.payment_intent || null, email: obj.customer_details?.email || obj.customer_email || null, amount_total: obj.amount_total });
        if (!order) return 'already-processed';
        const rows = order.items.map((l, i) => {
          const gross = l.unit_cents * l.qty; const { net } = vatSplit(gross);
          return saleRow(order, { kind: l.kind, item: l.name, qty: l.qty, net_cents: net, note: `ordine ${order.id.slice(0, 8)}`, provider_ref: `${order.id}:${i}` });
        });
        await db.insertSales(rows); return 'order-paid';
      }
      if (obj.mode === 'subscription') {
        const { user_id, plan_id } = obj.metadata || {}; if (!user_id || !plan_id || !obj.subscription) return 'no-membership-meta';
        await db.upsertMembership({ user_id, plan_id, provider_subscription_id: obj.subscription, status: 'pending' }); return 'membership-pending';
      }
      return 'ignored';
    }
    case 'invoice.paid': {
      const sub = obj.subscription; if (!sub) return 'no-subscription';
      const meta = obj.subscription_details?.metadata || {};
      const periodEnd = obj.lines?.data?.[0]?.period?.end;
      if (meta.user_id && meta.plan_id && periodEnd) await db.upsertMembership({ user_id: meta.user_id, plan_id: meta.plan_id, provider_subscription_id: sub, status: 'active', period_end: new Date(periodEnd * 1000).toISOString() });
      else if (periodEnd) await db.updateMembership(sub, { status: 'active', period_end: new Date(periodEnd * 1000).toISOString() });
      const gross = Number(obj.amount_paid) || 0;
      if (gross > 0) {
        const renewal = obj.billing_reason === 'subscription_cycle';
        await db.insertSales([saleRow(obj, { kind: renewal ? 'renewal' : 'membership', item: renewal ? 'Rinnovo abbonamento' : 'Abbonamento', qty: 1, net_cents: vatSplit(gross).net, note: `fattura ${obj.id}`, provider_ref: obj.id })]);
      }
      return 'invoice-paid';
    }
    case 'invoice.payment_failed':
      if (obj.subscription) { await db.updateMembership(obj.subscription, { status: 'past_due' }); return 'past-due'; }
      return 'ignored';
    case 'customer.subscription.deleted':
      await db.updateMembership(obj.id, { status: 'cancelled' }); return 'cancelled';
    case 'charge.refunded': {
      const pi = obj.payment_intent; const order = pi ? await db.findOrderByPaymentIntent(pi) : null;
      if (!order) return 'refund-unknown';
      const refunded = Number(obj.amount_refunded) || 0;
      if (obj.refunded === true || refunded >= order.total_cents) {
        if (!(await db.setOrderRefunded(order.id))) return 'already-refunded';
        await db.insertSales(order.items.map((l, i) => saleRow(order, { kind: l.kind, item: 'Rimborso: ' + l.name, qty: l.qty, net_cents: -vatSplit(l.unit_cents * l.qty).net, note: `rimborso ordine ${order.id.slice(0, 8)}`, provider_ref: `${order.id}:refund:${i}` })));
        return 'order-refunded';
      }
      await db.insertSales([saleRow(order, { kind: 'other', item: 'Rimborso parziale ordine', qty: 1, net_cents: -vatSplit(refunded).net, note: `ordine ${order.id.slice(0, 8)}`, provider_ref: `${obj.id}:partial:${refunded}` })]);
      return 'partial-refund';
    }
    default: return 'ignored';
  }
}
export { KIT_ITEMS };
