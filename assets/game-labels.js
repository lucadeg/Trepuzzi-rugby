// Action labels follow the site's language. Only marked controls are translated.
(function () {
  'use strict';
  const keys = [
    'games.play', 'games.choose', 'games.turbo.play', 'games.fantasy.play', 'games.academy.play',
    'turbo.start', 'turbo.resume', 'turbo.rematch', 'turbo.settings',
    'fantasy.quickStart', 'fantasy.autoFill', 'fantasy.start', 'fantasy.restart',
    'games.challenge', 'games.copyLink', 'academy.retry'
  ];
  const labels = {
    en: 'Play|Choose a game|Play Turbo Rugby|Play Fantasy Rugby|Train in the Academy|Kick off|Resume match|Rematch|Change difficulty|Quick play|Auto-fill squad|Start season|New season|Challenge a friend|Copy link|Try again',
    it: 'Gioca|Scegli il tuo gioco|Gioca a Turbo Rugby|Gioca a Fantasy Rugby|Allenati in Academy|Calcio d’inizio|Riprendi partita|Rivincita|Cambia difficoltà|Partita rapida|Completa automaticamente|Inizia la stagione|Nuova stagione|Sfida un amico|Copia link|Riprova',
    es: 'Jugar|Elige un juego|Jugar a Turbo Rugby|Jugar a Fantasy Rugby|Entrenar en la Academia|Saque inicial|Reanudar partido|Revancha|Cambiar dificultad|Partida rápida|Completar plantilla|Empezar temporada|Nueva temporada|Desafiar a un amigo|Copiar enlace|Reintentar',
    de: 'Spielen|Spiel auswählen|Turbo Rugby spielen|Fantasy Rugby spielen|In der Akademie trainieren|Ankick|Spiel fortsetzen|Revanche|Schwierigkeit ändern|Schnellspiel|Kader automatisch füllen|Saison starten|Neue Saison|Freund herausfordern|Link kopieren|Erneut versuchen',
    fr: 'Jouer|Choisis ton jeu|Jouer à Turbo Rugby|Jouer à Fantasy Rugby|Entraînement à l’académie|Coup d’envoi|Reprendre le match|Revanche|Changer la difficulté|Partie rapide|Compléter l’effectif|Commencer la saison|Nouvelle saison|Défier un ami|Copier le lien|Réessayer',
    pt: 'Jogar|Escolhe um jogo|Jogar Turbo Rugby|Jogar Fantasy Rugby|Treinar na academia|Pontapé de saída|Retomar partida|Desforra|Mudar dificuldade|Partida rápida|Completar equipa|Começar época|Nova época|Desafiar um amigo|Copiar ligação|Tentar novamente',
    zh: '开始游戏|选择游戏|玩 Turbo Rugby|玩 Fantasy Rugby|前往学院训练|开球|继续比赛|再战一场|更改难度|快速比赛|自动补齐阵容|开始赛季|新赛季|挑战好友|复制链接|重试',
    ja: 'プレイ|ゲームを選択|Turbo Rugby をプレイ|Fantasy Rugby をプレイ|アカデミーで練習|キックオフ|試合を再開|再戦|難易度を変更|クイックプレイ|自動編成|シーズン開始|新シーズン|友達に挑戦|リンクをコピー|再試行',
    ko: '플레이|게임 선택|Turbo Rugby 플레이|Fantasy Rugby 플레이|아카데미 훈련|킥오프|경기 재개|재경기|난이도 변경|빠른 경기|선수 자동 배정|시즌 시작|새 시즌|친구에게 도전|링크 복사|다시 시도',
    ru: 'Играть|Выбери игру|Играть в Turbo Rugby|Играть в Fantasy Rugby|Тренировка в академии|Начальный удар|Продолжить матч|Реванш|Изменить сложность|Быстрая игра|Автоподбор состава|Начать сезон|Новый сезон|Вызвать друга|Копировать ссылку|Повторить',
    ar: 'العب|اختر لعبة|العب Turbo Rugby|العب Fantasy Rugby|تدرب في الأكاديمية|ركلة البداية|استئناف المباراة|إعادة المباراة|تغيير الصعوبة|لعب سريع|إكمال التشكيلة تلقائيًا|بدء الموسم|موسم جديد|تحدَّ صديقًا|نسخ الرابط|إعادة المحاولة',
    hi: 'खेलें|खेल चुनें|Turbo Rugby खेलें|Fantasy Rugby खेलें|अकादमी में अभ्यास करें|किक ऑफ़|मैच जारी रखें|फिर खेलें|कठिनाई बदलें|त्वरित खेल|टीम अपने आप भरें|सीज़न शुरू करें|नया सीज़न|दोस्त को चुनौती दें|लिंक कॉपी करें|फिर कोशिश करें',
    nl: 'Spelen|Kies je spel|Turbo Rugby spelen|Fantasy Rugby spelen|Trainen in de academie|Aftrap|Wedstrijd hervatten|Revanche|Moeilijkheid wijzigen|Snel spelen|Team automatisch aanvullen|Seizoen starten|Nieuw seizoen|Daag een vriend uit|Link kopiëren|Opnieuw proberen',
    pl: 'Graj|Wybierz grę|Zagraj w Turbo Rugby|Zagraj w Fantasy Rugby|Trenuj w akademii|Rozpocznij mecz|Wznów mecz|Rewanż|Zmień trudność|Szybka gra|Uzupełnij skład|Rozpocznij sezon|Nowy sezon|Wyzwij znajomego|Kopiuj link|Spróbuj ponownie',
    tr: 'Oyna|Oyun seç|Turbo Rugby oyna|Fantasy Rugby oyna|Akademide antrenman yap|Başlama vuruşu|Maça devam et|Rövanş|Zorluğu değiştir|Hızlı oyun|Kadroyu otomatik tamamla|Sezonu başlat|Yeni sezon|Arkadaşına meydan oku|Bağlantıyı kopyala|Tekrar dene',
    sv: 'Spela|Välj spel|Spela Turbo Rugby|Spela Fantasy Rugby|Träna på akademin|Avspark|Fortsätt matchen|Returmatch|Ändra svårighetsgrad|Snabbspel|Fyll truppen automatiskt|Starta säsong|Ny säsong|Utmana en vän|Kopiera länk|Försök igen',
    da: 'Spil|Vælg spil|Spil Turbo Rugby|Spil Fantasy Rugby|Træn på akademiet|Kampstart|Fortsæt kampen|Revanche|Skift sværhedsgrad|Hurtigt spil|Udfyld holdet automatisk|Start sæson|Ny sæson|Udfordr en ven|Kopiér link|Prøv igen',
    fi: 'Pelaa|Valitse peli|Pelaa Turbo Rugbya|Pelaa Fantasy Rugbya|Harjoittele akatemiassa|Aloituspotku|Jatka ottelua|Uusintaottelu|Vaihda vaikeustasoa|Pikapeli|Täytä joukkue automaattisesti|Aloita kausi|Uusi kausi|Haasta ystävä|Kopioi linkki|Yritä uudelleen',
    no: 'Spill|Velg spill|Spill Turbo Rugby|Spill Fantasy Rugby|Tren på akademiet|Avspark|Fortsett kampen|Omkamp|Endre vanskelighetsgrad|Hurtigspill|Fyll laget automatisk|Start sesong|Ny sesong|Utfordre en venn|Kopier lenke|Prøv igjen',
    el: 'Παίξε|Επίλεξε παιχνίδι|Παίξε Turbo Rugby|Παίξε Fantasy Rugby|Προπόνηση στην ακαδημία|Σέντρα|Συνέχιση αγώνα|Ρεβάνς|Αλλαγή δυσκολίας|Γρήγορο παιχνίδι|Αυτόματη συμπλήρωση|Έναρξη σεζόν|Νέα σεζόν|Προκάλεσε έναν φίλο|Αντιγραφή συνδέσμου|Δοκίμασε ξανά',
    cs: 'Hrát|Vyber hru|Hrát Turbo Rugby|Hrát Fantasy Rugby|Trénovat v akademii|Výkop|Pokračovat v zápase|Odveta|Změnit obtížnost|Rychlá hra|Automaticky doplnit tým|Zahájit sezónu|Nová sezóna|Vyzvat kamaráda|Kopírovat odkaz|Zkusit znovu',
    ro: 'Joacă|Alege jocul|Joacă Turbo Rugby|Joacă Fantasy Rugby|Antrenează-te la academie|Lovitura de începere|Reia meciul|Revanșă|Schimbă dificultatea|Joc rapid|Completează automat echipa|Începe sezonul|Sezon nou|Provoacă un prieten|Copiază linkul|Încearcă din nou',
    hu: 'Játék|Válassz játékot|Turbo Rugby indítása|Fantasy Rugby indítása|Edzés az akadémián|Kezdőrúgás|Mérkőzés folytatása|Visszavágó|Nehézség módosítása|Gyors játék|Keret automatikus feltöltése|Idény indítása|Új idény|Hívd ki egy barátodat|Link másolása|Újra',
    uk: 'Грати|Вибери гру|Грати в Turbo Rugby|Грати у Fantasy Rugby|Тренування в академії|Початковий удар|Продовжити матч|Реванш|Змінити складність|Швидка гра|Автозаповнення складу|Почати сезон|Новий сезон|Викликати друга|Копіювати посилання|Спробувати ще раз',
    vi: 'Chơi|Chọn trò chơi|Chơi Turbo Rugby|Chơi Fantasy Rugby|Tập luyện tại học viện|Phát bóng|Tiếp tục trận đấu|Đấu lại|Đổi độ khó|Chơi nhanh|Tự động điền đội hình|Bắt đầu mùa giải|Mùa giải mới|Thách đấu bạn bè|Sao chép liên kết|Thử lại',
    th: 'เล่น|เลือกเกม|เล่น Turbo Rugby|เล่น Fantasy Rugby|ฝึกที่อะคาเดมี|เริ่มเตะ|เล่นต่อ|แข่งอีกครั้ง|เปลี่ยนความยาก|เล่นด่วน|จัดทีมอัตโนมัติ|เริ่มฤดูกาล|ฤดูกาลใหม่|ท้าเพื่อน|คัดลอกลิงก์|ลองอีกครั้ง',
    id: 'Main|Pilih permainan|Main Turbo Rugby|Main Fantasy Rugby|Berlatih di akademi|Tendangan awal|Lanjutkan pertandingan|Tanding ulang|Ubah kesulitan|Main cepat|Lengkapi tim otomatis|Mulai musim|Musim baru|Tantang teman|Salin tautan|Coba lagi',
    ms: 'Main|Pilih permainan|Main Turbo Rugby|Main Fantasy Rugby|Berlatih di akademi|Sepak mula|Sambung perlawanan|Perlawanan semula|Ubah kesukaran|Main pantas|Lengkapkan pasukan automatik|Mulakan musim|Musim baharu|Cabar rakan|Salin pautan|Cuba lagi',
    he: 'שחקו|בחרו משחק|שחקו Turbo Rugby|שחקו Fantasy Rugby|אימון באקדמיה|בעיטת פתיחה|המשך משחק|משחק חוזר|שינוי רמת הקושי|משחק מהיר|השלמה אוטומטית של הסגל|התחלת עונה|עונה חדשה|אתגרו חבר|העתקת קישור|נסו שוב',
    bg: 'Играй|Избери игра|Играй Turbo Rugby|Играй Fantasy Rugby|Тренирай в академията|Начален удар|Продължи мача|Реванш|Смени трудността|Бърза игра|Автоматично попълване|Започни сезона|Нов сезон|Предизвикай приятел|Копирай връзката|Опитай пак',
    hr: 'Igraj|Odaberi igru|Igraj Turbo Rugby|Igraj Fantasy Rugby|Treniraj u akademiji|Početni udarac|Nastavi utakmicu|Uzvrat|Promijeni težinu|Brza igra|Automatski popuni momčad|Započni sezonu|Nova sezona|Izazovi prijatelja|Kopiraj poveznicu|Pokušaj ponovno',
    sk: 'Hrať|Vyber hru|Hrať Turbo Rugby|Hrať Fantasy Rugby|Trénovať v akadémii|Výkop|Pokračovať v zápase|Odveta|Zmeniť náročnosť|Rýchla hra|Automaticky doplniť tím|Začať sezónu|Nová sezóna|Vyzvať kamaráta|Kopírovať odkaz|Skúsiť znova',
    sr: 'Играј|Изабери игру|Играј Turbo Rugby|Играј Fantasy Rugby|Тренирај у академији|Почетни ударац|Настави утакмицу|Реванш|Промени тежину|Брза игра|Аутоматски попуни тим|Почни сезону|Нова сезона|Изазови пријатеља|Копирај везу|Покушај поново',
    lt: 'Žaisti|Pasirink žaidimą|Žaisti Turbo Rugby|Žaisti Fantasy Rugby|Treniruotis akademijoje|Pradinis smūgis|Tęsti rungtynes|Revanšas|Keisti sunkumą|Greitas žaidimas|Automatiškai užpildyti komandą|Pradėti sezoną|Naujas sezonas|Mesk iššūkį draugui|Kopijuoti nuorodą|Bandyti dar kartą',
    sl: 'Igraj|Izberi igro|Igraj Turbo Rugby|Igraj Fantasy Rugby|Treniraj v akademiji|Začetni udarec|Nadaljuj tekmo|Povratna tekma|Spremeni težavnost|Hitra igra|Samodejno dopolni ekipo|Začni sezono|Nova sezona|Izzovi prijatelja|Kopiraj povezavo|Poskusi znova',
    lv: 'Spēlēt|Izvēlies spēli|Spēlēt Turbo Rugby|Spēlēt Fantasy Rugby|Trenēties akadēmijā|Sākuma sitiens|Turpināt spēli|Atkārtota spēle|Mainīt grūtību|Ātrā spēle|Automātiski aizpildīt sastāvu|Sākt sezonu|Jauna sezona|Izaicināt draugu|Kopēt saiti|Mēģināt vēlreiz',
    et: 'Mängi|Vali mäng|Mängi Turbo Rugbyt|Mängi Fantasy Rugbyt|Treeni akadeemias|Avalöök|Jätka mängu|Kordusmäng|Muuda raskusastet|Kiirmäng|Täida meeskond automaatselt|Alusta hooaega|Uus hooaeg|Esita sõbrale väljakutse|Kopeeri link|Proovi uuesti',
    ca: 'Juga|Tria un joc|Juga a Turbo Rugby|Juga a Fantasy Rugby|Entrena a l’acadèmia|Servei inicial|Reprèn el partit|Revenja|Canvia la dificultat|Partida ràpida|Completa la plantilla|Comença la temporada|Temporada nova|Desafia un amic|Copia l’enllaç|Torna-ho a provar',
    tl: 'Maglaro|Pumili ng laro|Maglaro ng Turbo Rugby|Maglaro ng Fantasy Rugby|Magsanay sa akademya|Simula ng laban|Ituloy ang laban|Muling laban|Baguhin ang hirap|Mabilis na laro|Awtomatikong buuin ang koponan|Simulan ang season|Bagong season|Hamunin ang kaibigan|Kopyahin ang link|Subukan muli',
    fa: 'بازی|بازی را انتخاب کنید|بازی Turbo Rugby|بازی Fantasy Rugby|تمرین در آکادمی|ضربه آغازین|ادامه بازی|بازی دوباره|تغییر سختی|بازی سریع|تکمیل خودکار تیم|شروع فصل|فصل جدید|دوستت را به چالش بکش|کپی پیوند|تلاش دوباره'
  };
  if (typeof module === 'object' && module.exports) {
    module.exports = { keys, labels };
    return;
  }
  let current;
  function translate(node) {
    const index = keys.indexOf(node.dataset.i18n);
    if (index >= 0 && current[index] && node.textContent !== current[index]) node.textContent = current[index];
  }
  function apply(root) {
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    if (root.hasAttribute('data-i18n')) translate(root);
    root.querySelectorAll('[data-i18n]').forEach(translate);
  }
  const changes = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(apply)));
  function selectLanguage() {
    const lang = document.documentElement.lang.toLowerCase().split('-')[0];
    current = (Object.hasOwn(labels, lang) ? labels[lang] : labels.en).split('|');
    apply(document.body);
  }
  selectLanguage();
  changes.observe(document.body, { childList: true, subtree: true });
  new MutationObserver(selectLanguage).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
