import { createSessionClient } from './session-client.mjs';

if (typeof document !== 'undefined') startAccount();

function startAccount() {
  const meta = name => document.querySelector('meta[name="' + name + '"]')?.content;
  const base = meta('fantasy-api');
  // Static Pages has no account API. Never load the provider or collect details there.
  if (!base) return location.replace('../treputium/#arcade');
  const client = createSessionClient({ base, origin: location.origin });
  const sitekey = meta('treputium-turnstile');
  const services = new Set((meta('treputium-services') || '').split(' '));
  const byId = id => document.getElementById(id);
  const title = byId('account-title');
  const status = byId('account-status');
  const form = byId('public-auth');
  const tools = byId('account-tools');
  const password = byId('password');
  const submit = byId('submit');
  const mode = byId('mode');
  const retry = byId('retry');
  const logout = byId('logout');
  const copy = accountCopy(navigator.language || document.documentElement.lang);
  document.documentElement.lang = copy.language;
  document.documentElement.dir = copy.direction;
  for (const control of document.querySelectorAll('[data-i18n]')) {
    control.textContent = copy[control.dataset.i18n.split('.')[1]];
  }
  for (const link of tools.querySelectorAll('[data-service]')) {
    link.hidden = !services.has(link.dataset.service);
  }
  let session, widget;
  let registering = false;
  let captchaToken = '';
  let busy = false;
  let closed = false;
  const controller = new AbortController();
  const message = key => {
    status.dataset.i18n = key ? 'account.' + key : '';
    status.textContent = key ? copy[key] : '';
  };
  function setMode(register) {
    registering = register;
    const action = register ? 'register' : 'login';
    const alternate = register ? 'login' : 'register';
    title.dataset.i18n = submit.dataset.i18n = 'account.' + action;
    title.textContent = submit.textContent = copy[action];
    submit.value = action;
    mode.dataset.i18n = 'account.' + alternate;
    mode.textContent = copy[alternate];
    mode.value = alternate;
    byId('consent').hidden = byId('minimum').hidden = !register;
    byId('privacy').checked = false;
    byId('privacy').required = register;
    password.autocomplete = register ? 'new-password' : 'current-password';
    password.minLength = register ? 12 : 1;
    if (register) password.setAttribute('aria-describedby', 'minimum');
    else password.removeAttribute('aria-describedby');
    password.value = '';
    message();
  }
  function showGames() {
    form.hidden = true;
    tools.hidden = false;
    title.removeAttribute('data-i18n');
    title.textContent = 'Treputium';
    message();
  }
  function unavailable() {
    password.value = captchaToken = '';
    form.hidden = tools.hidden = true;
    retry.hidden = false;
    message('unavailable');
  }
  async function boot() {
    message('loading');
    try {
      session = await client.status(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
      if (closed) return;
      if (session) return showGames();
      if (!sitekey) return unavailable();
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(reject, 15000);
        script.onload = () => {
          clearTimeout(timeout);
          if (globalThis.turnstile) resolve();
          else reject();
        };
        script.onerror = () => { clearTimeout(timeout); reject(); };
        document.head.append(script);
      });
      if (closed) return;
      setMode(false);
      form.hidden = false;
      widget = globalThis.turnstile.render('#captcha', {
        sitekey,
        size: form.clientWidth < 300 ? 'compact' : 'flexible',
        callback(token) {
          if (closed) return;
          captchaToken = token;
          if (status.dataset.i18n === 'account.verify') message();
        },
        'expired-callback'() { captchaToken = ''; if (!closed && !busy) message('verify'); },
        'error-callback'() { captchaToken = ''; if (!closed) unavailable(); },
      });
    } catch { if (!closed) unavailable(); }
  }

  mode.onclick = () => {
    if (busy || closed) return;
    setMode(!registering);
    byId('email').focus();
  };
  retry.onclick = () => location.reload();
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || closed) return;
    if (!captchaToken) return message('verify');
    if (registering && (!byId('privacy').checked || password.value.length < 12)) return message('minimum');
    busy = submit.disabled = mode.disabled = true;
    message('loading');
    try {
      const response = await fetch(base + '/auth/' + (registering ? 'register' : 'password'), {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: byId('email').value.trim(), password: password.value, captchaToken }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      });
      const result = await response.json();
      if (closed) return;
      if (registering && response.status === 202 && result.accepted === true) {
        setMode(false);
        message('sent');
        return;
      }
      if (!response.ok || result.ok !== true) return message(response.status === 401 ? 'rejected' : 'unavailable');
      session = await client.status(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
      if (closed) return;
      if (!session) return unavailable();
      showGames();
      title.focus();
    } catch { if (!closed) unavailable(); }
    finally {
      password.value = captchaToken = '';
      busy = submit.disabled = mode.disabled = false;
      if (!closed && !form.hidden && widget !== undefined) globalThis.turnstile.reset(widget);
    }
  };
  logout.onclick = async () => {
    if (busy || closed || !session) return;
    busy = true;
    tools.hidden = true;
    message('loading');
    try {
      await client.logout(session.csrf);
      session = null;
      if (!closed) location.reload();
    } catch { if (!closed) unavailable(); }
    finally { busy = false; }
  };
  addEventListener('pagehide', () => {
    closed = true;
    controller.abort();
    session = null;
    password.value = captchaToken = '';
    form.hidden = tools.hidden = true;
  }, { once: true });
  addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  boot();
}

// Keep the same locale set as assets/game-labels.js. Each row follows the key order below.
export function accountCopy(locale) {
  const keys = 'login register email password minimum privacy logout retry verify unavailable rejected sent loading'.split(' ');
  const rows = {
    en: "Sign in|Create account|Email|Password|At least 12 characters|I have read the privacy policy|Sign out|Try again|Complete verification.|Service unavailable. Try again later.|Check your email and password.|If eligible, check your email to confirm.|Loading…",
    it: "Accedi|Crea account|Email|Password|Almeno 12 caratteri|Ho letto l’informativa sulla privacy|Esci|Riprova|Completa la verifica.|Servizio non disponibile. Riprova più tardi.|Controlla email e password.|Se la registrazione è possibile, riceverai un’email di conferma.|Caricamento…",
    es: "Iniciar sesión|Crear cuenta|Correo electrónico|Contraseña|Al menos 12 caracteres|He leído la política de privacidad|Cerrar sesión|Reintentar|Completa la verificación.|Servicio no disponible. Inténtalo más tarde.|Revisa tu correo y contraseña.|Si puedes registrarte, recibirás un correo de confirmación.|Cargando…",
    de: "Anmelden|Konto erstellen|E-Mail|Passwort|Mindestens 12 Zeichen|Ich habe die Datenschutzerklärung gelesen|Abmelden|Erneut versuchen|Schließe die Überprüfung ab.|Dienst nicht verfügbar. Versuche es später erneut.|Prüfe E-Mail und Passwort.|Falls die Registrierung möglich ist, erhältst du eine Bestätigung per E-Mail.|Wird geladen…",
    fr: "Se connecter|Créer un compte|Adresse e-mail|Mot de passe|Au moins 12 caractères|J’ai lu la politique de confidentialité|Se déconnecter|Réessayer|Terminez la vérification.|Service indisponible. Réessayez plus tard.|Vérifiez votre adresse e-mail et votre mot de passe.|Si l’inscription est possible, vous recevrez un e-mail de confirmation.|Chargement…",
    pt: "Entrar|Criar conta|E-mail|Senha|Pelo menos 12 caracteres|Li a política de privacidade|Sair|Tentar novamente|Conclua a verificação.|Serviço indisponível. Tente mais tarde.|Verifique seu e-mail e sua senha.|Se o cadastro for possível, você receberá um e-mail de confirmação.|Carregando…",
    zh: "登录|创建账户|电子邮箱|密码|至少 12 个字符|我已阅读隐私政策|退出登录|重试|请完成验证。|服务不可用，请稍后重试。|请检查邮箱和密码。|如果可以注册，您将收到确认邮件。|加载中…",
    ja: "ログイン|アカウント作成|メールアドレス|パスワード|12文字以上|プライバシーポリシーを読みました|ログアウト|再試行|認証を完了してください。|現在ご利用いただけません。後でもう一度お試しください。|メールアドレスとパスワードをご確認ください。|登録可能な場合は確認メールが届きます。|読み込み中…",
    ko: "로그인|계정 만들기|이메일|비밀번호|12자 이상|개인정보 처리방침을 읽었습니다|로그아웃|다시 시도|인증을 완료하세요.|서비스를 이용할 수 없습니다. 나중에 다시 시도하세요.|이메일과 비밀번호를 확인하세요.|가입이 가능한 경우 확인 이메일이 발송됩니다.|불러오는 중…",
    ru: "Войти|Создать аккаунт|Электронная почта|Пароль|Не менее 12 символов|Я прочитал политику конфиденциальности|Выйти|Повторить|Завершите проверку.|Сервис недоступен. Повторите попытку позже.|Проверьте почту и пароль.|Если регистрация возможна, вы получите письмо для подтверждения.|Загрузка…",
    ar: "تسجيل الدخول|إنشاء حساب|البريد الإلكتروني|كلمة المرور|12 حرفًا على الأقل|قرأت سياسة الخصوصية|تسجيل الخروج|إعادة المحاولة|أكمل التحقق.|الخدمة غير متاحة. حاول لاحقًا.|تحقق من البريد الإلكتروني وكلمة المرور.|إذا أمكن التسجيل فستصلك رسالة تأكيد بالبريد الإلكتروني.|جارٍ التحميل…",
    hi: "साइन इन करें|खाता बनाएँ|ईमेल|पासवर्ड|कम से कम 12 वर्ण|मैंने गोपनीयता नीति पढ़ ली है|साइन आउट करें|फिर कोशिश करें|सत्यापन पूरा करें।|सेवा उपलब्ध नहीं है। बाद में फिर कोशिश करें।|ईमेल और पासवर्ड जाँचें।|पंजीकरण संभव होने पर आपको पुष्टि का ईमेल मिलेगा।|लोड हो रहा है…",
    nl: "Inloggen|Account aanmaken|E-mailadres|Wachtwoord|Minimaal 12 tekens|Ik heb het privacybeleid gelezen|Uitloggen|Opnieuw proberen|Voltooi de controle.|Dienst niet beschikbaar. Probeer het later opnieuw.|Controleer je e-mailadres en wachtwoord.|Als aanmelden mogelijk is, ontvang je een bevestigingsmail.|Laden…",
    pl: "Zaloguj się|Utwórz konto|E-mail|Hasło|Co najmniej 12 znaków|Znam politykę prywatności|Wyloguj się|Spróbuj ponownie|Dokończ weryfikację.|Usługa niedostępna. Spróbuj później.|Sprawdź adres e-mail i hasło.|Jeśli rejestracja jest możliwa, otrzymasz e-mail z potwierdzeniem.|Ładowanie…",
    tr: "Giriş yap|Hesap oluştur|E-posta|Parola|En az 12 karakter|Gizlilik politikasını okudum|Çıkış yap|Tekrar dene|Doğrulamayı tamamla.|Hizmet kullanılamıyor. Daha sonra tekrar dene.|E-posta adresini ve parolanı kontrol et.|Kayıt mümkünse onay e-postası alacaksın.|Yükleniyor…",
    sv: "Logga in|Skapa konto|E-post|Lösenord|Minst 12 tecken|Jag har läst integritetspolicyn|Logga ut|Försök igen|Slutför verifieringen.|Tjänsten är inte tillgänglig. Försök igen senare.|Kontrollera e-postadress och lösenord.|Om du kan registrera dig får du en bekräftelse via e-post.|Laddar…",
    da: "Log ind|Opret konto|E-mail|Adgangskode|Mindst 12 tegn|Jeg har læst privatlivspolitikken|Log ud|Prøv igen|Fuldfør bekræftelsen.|Tjenesten er utilgængelig. Prøv igen senere.|Kontrollér e-mail og adgangskode.|Hvis du kan tilmelde dig, modtager du en bekræftelse via e-mail.|Indlæser…",
    fi: "Kirjaudu sisään|Luo tili|Sähköposti|Salasana|Vähintään 12 merkkiä|Olen lukenut tietosuojaselosteen|Kirjaudu ulos|Yritä uudelleen|Suorita vahvistus loppuun.|Palvelu ei ole käytettävissä. Yritä myöhemmin uudelleen.|Tarkista sähköpostiosoite ja salasana.|Jos rekisteröityminen onnistuu, saat vahvistusviestin sähköpostiisi.|Ladataan…",
    no: "Logg inn|Opprett konto|E-post|Passord|Minst 12 tegn|Jeg har lest personvernerklæringen|Logg ut|Prøv igjen|Fullfør bekreftelsen.|Tjenesten er utilgjengelig. Prøv igjen senere.|Sjekk e-postadresse og passord.|Hvis registrering er mulig, får du en bekreftelse på e-post.|Laster…",
    el: "Σύνδεση|Δημιουργία λογαριασμού|Email|Κωδικός πρόσβασης|Τουλάχιστον 12 χαρακτήρες|Διάβασα την πολιτική απορρήτου|Αποσύνδεση|Δοκιμή ξανά|Ολοκληρώστε την επαλήθευση.|Η υπηρεσία δεν είναι διαθέσιμη. Δοκιμάστε αργότερα.|Ελέγξτε το email και τον κωδικό σας.|Αν η εγγραφή είναι δυνατή, θα λάβετε email επιβεβαίωσης.|Φόρτωση…",
    cs: "Přihlásit se|Vytvořit účet|E-mail|Heslo|Alespoň 12 znaků|Přečetl jsem si zásady ochrany osobních údajů|Odhlásit se|Zkusit znovu|Dokončete ověření.|Služba není dostupná. Zkuste to později.|Zkontrolujte e-mail a heslo.|Pokud je registrace možná, obdržíte potvrzovací e-mail.|Načítání…",
    ro: "Autentificare|Creează un cont|E-mail|Parolă|Cel puțin 12 caractere|Am citit politica de confidențialitate|Deconectare|Încearcă din nou|Finalizează verificarea.|Serviciul este indisponibil. Încearcă mai târziu.|Verifică adresa de e-mail și parola.|Dacă înregistrarea este posibilă, vei primi un e-mail de confirmare.|Se încarcă…",
    hu: "Bejelentkezés|Fiók létrehozása|E-mail|Jelszó|Legalább 12 karakter|Elolvastam az adatvédelmi tájékoztatót|Kijelentkezés|Újra|Fejezd be az ellenőrzést.|A szolgáltatás nem érhető el. Próbáld újra később.|Ellenőrizd az e-mail-címet és a jelszót.|Ha a regisztráció lehetséges, megerősítő e-mailt kapsz.|Betöltés…",
    uk: "Увійти|Створити обліковий запис|Електронна пошта|Пароль|Щонайменше 12 символів|Я прочитав політику конфіденційності|Вийти|Спробувати ще раз|Завершіть перевірку.|Сервіс недоступний. Спробуйте пізніше.|Перевірте пошту та пароль.|Якщо реєстрація можлива, ви отримаєте лист для підтвердження.|Завантаження…",
    vi: "Đăng nhập|Tạo tài khoản|Email|Mật khẩu|Ít nhất 12 ký tự|Tôi đã đọc chính sách quyền riêng tư|Đăng xuất|Thử lại|Hoàn tất xác minh.|Dịch vụ không khả dụng. Vui lòng thử lại sau.|Kiểm tra email và mật khẩu.|Nếu có thể đăng ký, bạn sẽ nhận được email xác nhận.|Đang tải…",
    th: "เข้าสู่ระบบ|สร้างบัญชี|อีเมล|รหัสผ่าน|อย่างน้อย 12 ตัวอักษร|ฉันอ่านนโยบายความเป็นส่วนตัวแล้ว|ออกจากระบบ|ลองอีกครั้ง|โปรดยืนยันตัวตนให้เสร็จสิ้น|ไม่สามารถใช้บริการได้ โปรดลองใหม่ภายหลัง|ตรวจสอบอีเมลและรหัสผ่าน|หากสมัครได้ คุณจะได้รับอีเมลยืนยัน|กำลังโหลด…",
    id: "Masuk|Buat akun|Email|Kata sandi|Minimal 12 karakter|Saya sudah membaca kebijakan privasi|Keluar|Coba lagi|Selesaikan verifikasi.|Layanan tidak tersedia. Coba lagi nanti.|Periksa email dan kata sandi.|Jika pendaftaran memungkinkan, Anda akan menerima email konfirmasi.|Memuat…",
    ms: "Log masuk|Cipta akaun|E-mel|Kata laluan|Sekurang-kurangnya 12 aksara|Saya telah membaca dasar privasi|Log keluar|Cuba lagi|Lengkapkan pengesahan.|Perkhidmatan tidak tersedia. Cuba lagi nanti.|Semak e-mel dan kata laluan.|Jika pendaftaran dibenarkan, anda akan menerima e-mel pengesahan.|Memuatkan…",
    he: "כניסה|יצירת חשבון|דוא״ל|סיסמה|לפחות 12 תווים|קראתי את מדיניות הפרטיות|יציאה|ניסיון נוסף|יש להשלים את האימות.|השירות אינו זמין. יש לנסות שוב מאוחר יותר.|יש לבדוק את כתובת הדוא״ל והסיסמה.|אם ההרשמה אפשרית יישלח אליך דוא״ל לאישור.|בטעינה…",
    bg: "Вход|Създаване на профил|Имейл|Парола|Поне 12 знака|Прочетох политиката за поверителност|Изход|Опитайте отново|Завършете проверката.|Услугата не е достъпна. Опитайте по-късно.|Проверете имейла и паролата.|Ако регистрацията е възможна, ще получите имейл за потвърждение.|Зареждане…",
    hr: "Prijava|Izradi račun|E-pošta|Lozinka|Najmanje 12 znakova|Pročitao sam pravila privatnosti|Odjava|Pokušaj ponovno|Dovršite provjeru.|Usluga nije dostupna. Pokušajte kasnije.|Provjerite e-poštu i lozinku.|Ako je registracija moguća, primit ćete poruku za potvrdu.|Učitavanje…",
    sk: "Prihlásiť sa|Vytvoriť účet|E-mail|Heslo|Aspoň 12 znakov|Prečítal som si zásady ochrany osobných údajov|Odhlásiť sa|Skúsiť znova|Dokončite overenie.|Služba je nedostupná. Skúste to neskôr.|Skontrolujte e-mail a heslo.|Ak je registrácia možná, dostanete potvrdzovací e-mail.|Načítava sa…",
    sr: "Пријава|Направи налог|Е-пошта|Лозинка|Најмање 12 знакова|Прочитао сам политику приватности|Одјава|Покушај поново|Завршите проверу.|Услуга није доступна. Покушајте касније.|Проверите адресу е-поште и лозинку.|Ако је регистрација могућа, добићете поруку за потврду.|Учитавање…",
    lt: "Prisijungti|Sukurti paskyrą|El. paštas|Slaptažodis|Bent 12 simbolių|Perskaičiau privatumo politiką|Atsijungti|Bandyti dar kartą|Užbaikite patvirtinimą.|Paslauga nepasiekiama. Bandykite vėliau.|Patikrinkite el. paštą ir slaptažodį.|Jei galėsite registruotis, gausite patvirtinimo laišką.|Įkeliama…",
    sl: "Prijava|Ustvari račun|E-pošta|Geslo|Najmanj 12 znakov|Prebral sem pravilnik o zasebnosti|Odjava|Poskusi znova|Dokončajte preverjanje.|Storitev ni na voljo. Poskusite pozneje.|Preverite e-pošto in geslo.|Če je registracija mogoča, boste prejeli potrditveno e-pošto.|Nalaganje…",
    lv: "Pieteikties|Izveidot kontu|E-pasts|Parole|Vismaz 12 rakstzīmes|Esmu izlasījis privātuma politiku|Izrakstīties|Mēģināt vēlreiz|Pabeidziet pārbaudi.|Pakalpojums nav pieejams. Mēģiniet vēlāk.|Pārbaudiet e-pastu un paroli.|Ja reģistrācija būs iespējama, saņemsiet apstiprinājuma e-pastu.|Ielādē…",
    et: "Logi sisse|Loo konto|E-post|Parool|Vähemalt 12 märki|Olen lugenud privaatsuspoliitikat|Logi välja|Proovi uuesti|Lõpeta kinnitamine.|Teenus pole saadaval. Proovi hiljem uuesti.|Kontrolli e-posti aadressi ja parooli.|Kui registreerimine on võimalik, saad kinnituskirja.|Laadimine…",
    ca: "Inicia la sessió|Crea un compte|Correu electrònic|Contrasenya|Com a mínim 12 caràcters|He llegit la política de privacitat|Tanca la sessió|Torna-ho a provar|Completa la verificació.|Servei no disponible. Torna-ho a provar més tard.|Comprova el correu i la contrasenya.|Si et pots registrar, rebràs un correu de confirmació.|S’està carregant…",
    tl: "Mag-sign in|Gumawa ng account|Email|Password|Hindi bababa sa 12 character|Nabasa ko ang patakaran sa privacy|Mag-sign out|Subukan ulit|Kumpletuhin ang pag-verify.|Hindi available ang serbisyo. Subukan ulit mamaya.|Tingnan ang email at password mo.|Kung puwedeng magparehistro, makakatanggap ka ng email para sa kumpirmasyon.|Naglo-load…",
    fa: "ورود|ایجاد حساب|ایمیل|گذرواژه|حداقل 12 نویسه|سیاست حریم خصوصی را خوانده‌ام|خروج|تلاش دوباره|تأیید را کامل کنید.|سرویس در دسترس نیست. بعداً تلاش کنید.|ایمیل و گذرواژه را بررسی کنید.|اگر ثبت‌نام ممکن باشد، ایمیل تأیید دریافت خواهید کرد.|در حال بارگذاری…",
  };
  const prefix = String(locale).toLowerCase().split(/[-_]/)[0];
  const code = ({ nb: 'no', nn: 'no', fil: 'tl' })[prefix] || prefix;
  const language = Object.hasOwn(rows, code) ? code : 'en';
  const values = rows[language].split('|');
  return {
    language,
    direction: ['ar', 'fa', 'he'].includes(language) ? 'rtl' : 'ltr',
    ...Object.fromEntries(keys.map((key, index) => [key, values[index]])),
  };
}
