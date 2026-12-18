// Crea una sessione Stripe Checkout. I prezzi sono ricalcolati qui dal catalogo (mai dal client).
// Deploy: supabase functions deploy checkout --no-verify-jwt   (vedi docs/payments-setup.md)
import { priceCart, cartSessionParams, membershipSessionParams, formBody, PayError } from '../../../backend/payments-core.mjs';

const env = (k: string) => Deno.env.get(k) ?? '';
const SB = env('SUPABASE_URL'), SERVICE = env('SUPABASE_SERVICE_ROLE_KEY'), ANON = env('SUPABASE_ANON_KEY');
const STRIPE = env('STRIPE_SECRET_KEY'), SITE = env('SITE_URL').replace(/\/$/, '');
const ORIGINS = env('ALLOWED_ORIGINS').split(',').map(s => s.trim()).filter(Boolean);

const rest = (path: string, init: RequestInit = {}) => fetch(SB + '/rest/v1/' + path, { ...init, headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE, 'Content-Type': 'application/json', ...(init.headers || {}) } });
const cors = (req: Request) => { const o = req.headers.get('origin') || ''; return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0] || '', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }; };
const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
const stripe = (path: string, params: unknown) => fetch('https://api.stripe.com/v1/' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + STRIPE, 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody(params as Record<string, unknown>) });

// Limite anti-abuso basato sul database: ordini creati di recente (per email e in totale).
const recent = async (filter: string, minutes: number) => {
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  const r = await rest(`shop_orders?select=id&created_at=gte.${encodeURIComponent(since)}${filter}`, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
  return Number((r.headers.get('content-range') || '').split('/')[1]) || 0;
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method' });
  if (!STRIPE || !SITE || !SERVICE) return json(req, 503, { error: 'not_configured' });
  const origin = req.headers.get('origin') || '';
  if (ORIGINS.length && !ORIGINS.includes(origin)) return json(req, 403, { error: 'origin' });
  let body: any; try { body = await req.json(); } catch { return json(req, 400, { error: 'json' }); }
  try {
    // Interruttore dal pannello admin: shop.checkout = 'on'
    const flag = await (await rest('site_content?select=value&key=eq.shop.checkout')).json();
    if (flag?.[0]?.value !== 'on') return json(req, 503, { error: 'disabled' });

    if (body?.type === 'membership') {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
      const u = await fetch(SB + '/auth/v1/user', { headers: { apikey: ANON, Authorization: 'Bearer ' + jwt } });
      if (!u.ok) return json(req, 401, { error: 'auth' });
      const user = await u.json();
      const slug = String(body.plan || '');
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return json(req, 400, { error: 'plan' });
      const plans = await (await rest(`membership_plans?select=id,name,price_cents,billing_interval&active=eq.true&slug=eq.${slug}`)).json();
      if (!plans?.length) return json(req, 404, { error: 'plan' });
      const r = await stripe('checkout/sessions', membershipSessionParams({ plan: plans[0], userId: user.id, email: user.email, siteUrl: SITE }));
      const s = await r.json(); if (!r.ok) return json(req, 502, { error: 'provider' });
      return json(req, 200, { url: s.url });
    }

    const email = String(body?.email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160) return json(req, 400, { error: 'email' });
    if (await recent('&email=eq.' + encodeURIComponent(email), 60) >= 5 || await recent('', 10) >= 100) return json(req, 429, { error: 'rate_limited' });
    const overrides = await (await rest('shop_overrides?select=*')).json();
    const cart = priceCart(body?.items, Array.isArray(overrides) ? overrides : []);
    const items = cart.lines.map(({ cfg, ...l }: any) => l);
    const ins = await rest('shop_orders', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ email, items, total_cents: cart.total_cents }) });
    const order = (await ins.json())?.[0]; if (!ins.ok || !order) return json(req, 500, { error: 'order' });
    const r = await stripe('checkout/sessions', cartSessionParams({ lines: cart.lines, email, orderId: order.id, siteUrl: SITE }));
    const s = await r.json(); if (!r.ok) return json(req, 502, { error: 'provider' });
    await rest('shop_orders?id=eq.' + order.id, { method: 'PATCH', body: JSON.stringify({ provider_session_id: s.id }) });
    return json(req, 200, { url: s.url });
  } catch (e) {
    if (e instanceof PayError) return json(req, 422, { error: e.code });
    return json(req, 500, { error: 'server' });
  }
});
