// Edge Function Supabase per invio email di conferma/benvenuto tramite Resend (piano gratuito: 3.000 email/mese).
// Segreti richiesti in Supabase Secrets (MAI nel repository):
//   RESEND_API_KEY
//   RESEND_FROM (es. "Trepuzzi Rugby <noreply@tuodominio.it>" oppure "Trepuzzi Rugby <onboarding@resend.dev>" in test)

const ALLOWED_ORIGINS = [
  'https://lucadeg.github.io',
  'http://127.0.0.1:8765',
  'http://localhost:8765'
];

function corsHeaders(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };
}

function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const headers = { ...corsHeaders(origin), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });

  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM') || 'Trepuzzi Rugby <onboarding@resend.dev>';
  if (!apiKey) {
    return new Response(JSON.stringify({ sent: false, reason: 'RESEND_NOT_CONFIGURED' }), { status: 200, headers });
  }

  let body: { email?: string; first_name?: string; username?: string; is_minor?: boolean; redirect_to?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const firstName = escapeHtml(String(body.first_name || 'Atleta').trim().slice(0, 60));
  const username = escapeHtml(String(body.username || '').trim().slice(0, 24));
  const isMinor = Boolean(body.is_minor);
  if (!email || !email.includes('@')) {
    return new Response(JSON.stringify({ error: 'Invalid email' }), { status: 400, headers });
  }

  const minorNote = isMinor
    ? '<p><strong>Account minorenne:</strong> lo staff verificherà l’autorizzazione firmata del genitore/tutore prima dell’abilitazione completa.</p>'
    : '';

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#091324;color:#f5f7fb;border-radius:12px">
      <h1 style="color:#ffda35;margin:0 0 12px">Benvenuto in Trepuzzi Rugby</h1>
      <p>Ciao <strong>${firstName}</strong>,</p>
      <p>la tua richiesta di registrazione con nome utente <strong>${username}</strong> è stata ricevuta.</p>
      <p>Controlla anche il messaggio di conferma di Supabase Auth per completare l'attivazione dell'indirizzo email.</p>
      ${minorNote}
      <p style="margin-top:20px;font-size:13px;color:#c6d0df">Salento XV Trepuzzi Rugby ASD · Non rispondere a questa email automatica.</p>
    </div>
  `;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Richiesta di registrazione ricevuta · Trepuzzi Rugby',
      html
    })
  });

  if (!res.ok) {
    return new Response(JSON.stringify({ sent: false, status: res.status }), { status: 200, headers });
  }
  return new Response(JSON.stringify({ sent: true }), { status: 200, headers });
});
