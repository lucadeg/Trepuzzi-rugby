(function () {
  'use strict';
  const BASE = 'https://lsyuurxsxyyonjhkcuxe.supabase.co';
  const KEY = 'sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

  const $ = id => document.getElementById(id);
  const form = $('register-form');
  const statusEl = $('reg-status');
  let registeredEmail = '';

  function setStatus(el, msg, isErr) {
    el.textContent = msg;
    el.className = 'status ' + (isErr ? 'err' : 'ok');
  }

  function updateMinorSection() {
    const raw = $('age').value;
    const age = Number(raw);
    const isMinor = raw !== '' && Number.isFinite(age) && age >= 5 && age < 18;
    $('minor-section').hidden = !isMinor;
    $('guardian_name').required = isMinor;
    $('guardian_contact').required = isMinor;
    $('guardian_file').required = isMinor;
    return isMinor;
  }

  $('age').addEventListener('input', updateMinorSection);

  function validate() {
    const data = {
      first_name: $('first_name').value.trim(),
      last_name: $('last_name').value.trim(),
      username: $('username').value.trim(),
      email: $('email').value.trim().toLowerCase(),
      password: $('password').value,
      password_confirm: $('password_confirm').value,
      phone: $('phone').value.trim(),
      city: $('city').value.trim(),
      age: Number($('age').value),
      team: $('team').value.trim() || null,
      card_number: $('card_number').value.trim() || null,
      guardian_name: $('guardian_name').value.trim() || null,
      guardian_contact: $('guardian_contact').value.trim() || null,
      guardian_file: $('guardian_file').files[0] || null,
      accept_terms: $('accept_terms').checked,
      accept_privacy: $('accept_privacy').checked
    };
    if (!data.first_name || !data.last_name) return { error: 'Inserisci nome e cognome.' };
    if (!/^[A-Za-z0-9._-]{3,24}$/.test(data.username)) return { error: 'Il nome utente deve avere 3-24 caratteri (lettere, numeri, punto, trattino).' };
    if (!data.email || !data.email.includes('@')) return { error: 'Inserisci un indirizzo email valido.' };
    if (data.password.length < 8) return { error: 'La password deve contenere almeno 8 caratteri.' };
    if (data.password !== data.password_confirm) return { error: 'Le password non coincidono.' };
    if (!data.phone) return { error: 'Inserisci un numero di telefono.' };
    if (!data.city) return { error: 'Inserisci la città di residenza.' };
    if (!Number.isInteger(data.age) || data.age < 5 || data.age > 100) return { error: "Inserisci un'età valida (5-100)." };

    const isMinor = data.age < 18;
    if (isMinor) {
      if (!data.guardian_name || !data.guardian_contact) return { error: 'Per i minorenni sono obbligatori nome e recapito del genitore o tutore.' };
      if (!data.guardian_file) return { error: "Per i minorenni è obbligatorio allegare l'autorizzazione firmata." };
      if (!ALLOWED_TYPES.includes(data.guardian_file.type)) return { error: 'Formato non valido per l’autorizzazione (usa PDF, PNG, JPEG o WebP).' };
      if (data.guardian_file.size > MAX_FILE_BYTES) return { error: 'Il file supera la dimensione massima di 5 MB.' };
    }
    if (!data.accept_terms) return { error: 'Devi accettare i Termini e condizioni.' };
    if (!data.accept_privacy) return { error: "Devi accettare l'Informativa sulla privacy." };
    return { data, isMinor };
  }

  async function postJson(path, body, token) {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: {
        apikey: KEY,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, json };
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    updateMinorSection();
    const check = validate();
    if (check.error) {
      setStatus(statusEl, check.error, true);
      return;
    }
    const { data, isMinor } = check;
    const btn = $('submit-btn');
    btn.disabled = true;
    setStatus(statusEl, 'Registrazione in corso…', false);

    const nowIso = new Date().toISOString();
    const redirectTo = new URL('../#login', location.href).href;

    const payload = {
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          first_name: data.first_name,
          last_name: data.last_name,
          username: data.username,
          phone: data.phone,
          city: data.city,
          age: data.age,
          is_minor: isMinor,
          team: data.team,
          card_number: data.card_number,
          guardian_name: isMinor ? data.guardian_name : null,
          guardian_contact: isMinor ? data.guardian_contact : null,
          guardian_doc_filename: isMinor && data.guardian_file ? data.guardian_file.name : null,
          terms_accepted_at: nowIso,
          privacy_accepted_at: nowIso
        }
      }
    };

    try {
      const res = await postJson('/auth/v1/signup', payload);
      if (!res.ok) {
        const msg = res.json?.msg || res.json?.error_description || res.json?.message || ('Errore HTTP ' + res.status);
        throw new Error(msg);
      }

      // Se presente, invia email di benvenuto/conferma anche tramite Edge Function Resend (graceful fallback)
      try {
        await postJson('/functions/v1/send-confirmation', {
          email: data.email,
          first_name: data.first_name,
          username: data.username,
          is_minor: isMinor,
          redirect_to: redirectTo
        });
      } catch { /* fallback silenzioso all'email nativa di Supabase Auth */ }

      // Se minore con sessione attiva, carica l'autorizzazione firmata nel bucket privato parental-consents
      const accessToken = res.json?.access_token;
      if (isMinor && data.guardian_file && accessToken && res.json?.user?.id) {
        const safeName = data.guardian_file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
        const objPath = res.json.user.id + '/' + Date.now() + '-' + safeName;
        await fetch(BASE + '/storage/v1/object/parental-consents/' + objPath, {
          method: 'POST',
          headers: {
            apikey: KEY,
            Authorization: 'Bearer ' + accessToken,
            'Content-Type': data.guardian_file.type
          },
          body: data.guardian_file
        }).catch(() => { /* sarà gestito manualmente dal club in fase di verifica */ });
      }

      registeredEmail = data.email;
      $('form-panel').hidden = true;
      $('confirm-panel').hidden = false;
      $('confirm-msg').textContent =
        'Abbiamo inviato una email di conferma a ' + data.email + '. ' +
        'Apri il link contenuto nel messaggio per attivare il tuo account.' +
        (isMinor ? ' Per i minorenni, il club verificherà anche l’autorizzazione dei genitori.' : '');
      $('confirm-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setStatus(statusEl, 'Registrazione non riuscita: ' + (err.message || 'servizio temporaneamente non disponibile.'), true);
    } finally {
      btn.disabled = false;
    }
  });

  $('resend-btn').addEventListener('click', async () => {
    if (!registeredEmail) return;
    const btn = $('resend-btn');
    btn.disabled = true;
    try {
      const res = await postJson('/auth/v1/resend', { type: 'signup', email: registeredEmail });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setStatus($('resend-status'), 'Email di conferma reinviata a ' + registeredEmail + '.', false);
    } catch {
      setStatus($('resend-status'), 'Impossibile reinviare al momento. Riprova tra qualche minuto.', true);
    } finally {
      btn.disabled = false;
    }
  });
})();
