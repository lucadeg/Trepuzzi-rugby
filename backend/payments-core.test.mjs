import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { priceCart, vatSplit, verifyStripeSignature, formBody, cartSessionParams, membershipSessionParams, processEvent, PayError } from './payments-core.mjs';

test('IVA: scorporo 22% da importo lordo', () => {
  assert.deepEqual(vatSplit(6100), { net: 5000, vat: 1100, gross: 6100 });
  const s = vatSplit(18999); assert.equal(s.net + s.vat, 18999);
});

test('prezzi decisi dal server: il client non può imporre importi', () => {
  const c = priceCart([{ model: 'kit-completo-2728', type: 'bag', qty: 2, price: 1, unit_cents: 1, ksz: { giubbotto: 'L' } }]);
  assert.equal(c.lines[0].unit_cents, 18999); assert.equal(c.total_cents, 37998); assert.equal(c.lines[0].kind, 'package');
  const d = priceCart([{ model: 'drago', type: 'jersey', name: 'rossi', number: '10', ctext: 'Forza', logo: true }]);
  assert.equal(d.lines[0].unit_cents, 7700); assert.match(d.lines[0].desc, /logo da inviare/);
});

test('override admin: prezzo e prodotto nascosto rispettati, ripetibile', () => {
  const rows = [{ product_id: 'kit-borsone-2728', price_cents: 3500, hidden: false }, { product_id: 'gadget-penne', hidden: true }];
  assert.equal(priceCart([{ model: 'kit-borsone-2728', type: 'bag' }], rows).lines[0].unit_cents, 3500);
  assert.equal(priceCart([{ model: 'kit-borsone-2728', type: 'bag' }], rows).lines[0].unit_cents, 3500);
  assert.throws(() => priceCart([{ model: 'gadget-penne', type: 'pen' }], rows), e => e instanceof PayError && e.code === 'product_unavailable');
  assert.equal(priceCart([{ model: 'kit-borsone-2728', type: 'bag' }], []).lines[0].unit_cents, 3999);
});

test('carrello: vuoto, troppo grande, modello sconosciuto', () => {
  assert.throws(() => priceCart([]), PayError);
  assert.throws(() => priceCart(Array(21).fill({ model: 'drago' })), PayError);
  assert.throws(() => priceCart([{ model: 'inesistente' }]), PayError);
  assert.throws(() => priceCart('x'), PayError);
});

test('firma webhook Stripe', () => {
  const secret = 'whsec_test', payload = '{"id":"evt_1"}', t = 1_800_000_000;
  const v1 = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  assert.equal(verifyStripeSignature(payload, `t=${t},v1=${v1}`, secret, t + 10), true);
  assert.equal(verifyStripeSignature(payload + ' ', `t=${t},v1=${v1}`, secret, t + 10), false);
  assert.equal(verifyStripeSignature(payload, `t=${t},v1=${v1}`, 'altro', t + 10), false);
  assert.equal(verifyStripeSignature(payload, `t=${t},v1=${v1}`, secret, t + 3600), false);
  assert.equal(verifyStripeSignature(payload, `t=${t},v1=zz`, secret, t), false);
  assert.equal(verifyStripeSignature(payload, '', secret, t), false);
});

test('parametri Stripe: importi in centesimi, metadati ordine, codifica annidata', () => {
  const { lines } = priceCart([{ model: 'kit-borsone-2728', type: 'bag', qty: 3 }]);
  const p = cartSessionParams({ lines, email: 'a@b.it', orderId: 'o-1', siteUrl: 'https://x.it/Trepuzzi-rugby' });
  assert.equal(p.line_items[0].price_data.unit_amount, 3999); assert.equal(p.line_items[0].quantity, 3);
  const body = formBody(p);
  assert.match(body, /line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=3999/); assert.match(body, /metadata%5Border_id%5D=o-1/);
  const m = membershipSessionParams({ plan: { id: 'p1', name: 'Tifoso', price_cents: 2000, billing_interval: 'year' }, userId: 'u1', email: 'a@b.it', siteUrl: 'https://x.it' });
  assert.equal(m.line_items[0].price_data.recurring.interval, 'year'); assert.equal(m.subscription_data.metadata.user_id, 'u1');
});

function fakeDb() {
  const d = { orders: new Map(), sales: new Map(), memberships: new Map() };
  return Object.assign(d, {
    async setOrderPaid(id, patch) { const o = d.orders.get(id); if (!o || o.status !== 'pending') return null; Object.assign(o, patch, { status: 'paid' }); return o; },
    async insertSales(rows) { for (const r of rows) if (!d.sales.has(r.provider_ref)) d.sales.set(r.provider_ref, r); },
    async upsertMembership(m) { d.memberships.set(m.provider_subscription_id, { ...(d.memberships.get(m.provider_subscription_id) || {}), ...m }); },
    async updateMembership(sub, patch) { const m = d.memberships.get(sub); if (m) Object.assign(m, patch); },
    async findOrderByPaymentIntent(pi) { return [...d.orders.values()].find(o => o.provider_payment_id === pi) || null; },
    async setOrderRefunded(id) { const o = d.orders.get(id); if (!o || o.status !== 'paid') return false; o.status = 'refunded'; return true; }
  });
}
const mkOrder = () => { const c = priceCart([{ model: 'kit-borsone-2728', type: 'bag', qty: 2 }, { model: 'drago', type: 'jersey' }]); return { id: 'aaaaaaaa-1111', status: 'pending', total_cents: c.total_cents, items: c.lines.map(({ cfg, ...l }) => l) }; };

test('ordine pagato: una sola volta, vendite con IVA, rimborso totale con righe negative', async () => {
  const db = fakeDb(); const order = mkOrder(); db.orders.set(order.id, order);
  const ev = { type: 'checkout.session.completed', data: { object: { mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', metadata: { order_id: order.id }, customer_details: { email: 'a@b.it' } } } };
  assert.equal(await processEvent(ev, db), 'order-paid');
  assert.equal(await processEvent(ev, db), 'already-processed');
  assert.equal(db.sales.size, 2);
  const row = db.sales.get(order.id + ':0'); assert.equal(row.net_cents, vatSplit(3999 * 2).net); assert.equal(row.vat_rate, 22);
  assert.equal(await processEvent({ type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount_refunded: order.total_cents } } }, db), 'order-refunded');
  assert.equal(await processEvent({ type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount_refunded: order.total_cents } } }, db), 'already-refunded');
  assert.equal(db.sales.size, 4); assert.ok(db.sales.get(order.id + ':refund:0').net_cents < 0);
});

test('pagamento non ancora incassato non registra nulla', async () => {
  const db = fakeDb(); const order = mkOrder(); db.orders.set(order.id, order);
  assert.equal(await processEvent({ type: 'checkout.session.completed', data: { object: { mode: 'payment', payment_status: 'unpaid', metadata: { order_id: order.id } } } }, db), 'waiting-payment');
  assert.equal(order.status, 'pending'); assert.equal(db.sales.size, 0);
});

test('abbonamento: attivazione, rinnovo, mancato pagamento, cancellazione', async () => {
  const db = fakeDb(); const meta = { user_id: 'u1', plan_id: 'p1' };
  await processEvent({ type: 'checkout.session.completed', data: { object: { mode: 'subscription', subscription: 'sub_1', metadata: meta } } }, db);
  assert.equal(db.memberships.get('sub_1').status, 'pending');
  const inv = (id, reason, end) => ({ type: 'invoice.paid', data: { object: { id, subscription: 'sub_1', billing_reason: reason, amount_paid: 2400, subscription_details: { metadata: meta }, lines: { data: [{ period: { end } }] } } } });
  await processEvent(inv('in_1', 'subscription_create', 1_900_000_000), db);
  assert.equal(db.memberships.get('sub_1').status, 'active'); assert.equal(db.sales.get('in_1').kind, 'membership');
  await processEvent(inv('in_2', 'subscription_cycle', 1_931_536_000), db);
  assert.equal(db.sales.get('in_2').kind, 'renewal'); assert.equal(db.sales.get('in_2').net_cents, vatSplit(2400).net);
  await processEvent(inv('in_2', 'subscription_cycle', 1_931_536_000), db); assert.equal(db.sales.size, 2);
  await processEvent({ type: 'invoice.payment_failed', data: { object: { subscription: 'sub_1' } } }, db); assert.equal(db.memberships.get('sub_1').status, 'past_due');
  await processEvent({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_1' } } }, db); assert.equal(db.memberships.get('sub_1').status, 'cancelled');
});
