// Статистика проходження Burr. Без згоди гравця тут нічого не записується й не надсилається.
// Файл не залежить від нутрощів гри: читає лише те, що видно на сторінці, і збереження.
// Спирається на: #secName, #falls, body.menu, #pause.show, екрани меню [data-scr], ключі bug-slot, bug-save-N, bug-trinkets.
(() => {
  const C = window.BURR || {}, $ = s => document.querySelector(s);
  const URL_ = String(C.feedback || '').trim(), contact = String(C.contact || '').trim(), owner = String(C.owner || '').trim();
  const urlOk = /^https:\/\/script\.google\.com\/(a\/)?macros\/[\w./-]+\/exec$/.test(URL_) || (window.__FBURL && window.__FBURL === URL_);
  const menu = $('#menu'), sheet = $('#sheet');
  if (!urlOk || !contact || !owner || !menu || !sheet) return;

  const KEEP_DAYS = 180; // те саме число стоїть у server/Code.gs
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const json = k => { try { return JSON.parse(get(k)); } catch (e) { return null; } };
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const post = (o, last) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 2e4);
    return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o), redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: !!last, signal: c.signal })
      .then(r => r.json()).then(j => !!(j && j.ok)).catch(() => false).finally(() => clearTimeout(t));
  };

  // ---- Екран «Дані» й рядок у налаштуваннях ----
  const scr = document.createElement('div');
  scr.className = 'scr'; scr.dataset.scr = 'data'; scr.dataset.wide = '';
  scr.innerHTML = `
  <div class="top"><h2>Можна подивитися, як ти граєш?</h2></div>
  <div class="body">
   <p class="note big">Ми хочемо зрозуміти, чи гра цікава й де в ній застрягають. Якщо дозволиш, гра надсилатиме нам:</p>
   <p class="note big">до якої ділянки ти дійшов і скільки там грав · скільки разів упав · коли повертався до гри · останній ліхтар і печатки · версія гри, клавіатура чи геймпад, браузер, система й плавність картинки.</p>
   <p class="note big">Імені, пошти чи місця ми не питаємо й не записуємо. Реклами тут немає. Гра однакова, хоч «так», хоч «ні», а передумати можна будь-коли: «Налаштування» → «Твої дані».</p>
   <p class="note big" id="stMsg" role="status"></p>
   <button class="lnk" id="stMore" data-first aria-expanded="false">Докладніше</button>
   <div id="stFull" hidden style="margin-top:22px">
    <h3>Хто збирає</h3><p class="note">${esc(owner)}. Питання про дані: ${esc(contact)}.</p>
    <h3>Статистика</h3><p class="note">Лише за твоєю згодою. Браузер отримує випадковий код, щоб ми бачили, що повернувся той самий гравець. З ім’ям у відгуку ми цей код не пов’язуємо. Але альфу грають знайомі, їх мало, тож за часом гри ми теоретично могли б здогадатися, хто це. Записи зберігаються ${KEEP_DAYS} днів і потім стираються самі.</p>
    <h3>Відгуки</h3><p class="note">Надсилаються, лише коли ти сам натиснеш «Надіслати»: текст, ім’я, якщо впишеш, і технічний рядок, який видно під формою. Зберігаємо, доки працюємо над грою, або доки не попросиш видалити.</p>
    <h3>Що лежить у твоєму браузері</h3><p class="note">Збереження й налаштування: без них гра не пам’ятала б поступу. Твоя відповідь на це питання. А якщо погодишся, ще код гравця й остання ненадіслана статистика.</p>
    <h3>Хто ще це бачить</h3><p class="note">Записи лежать у Google Таблиці, а сама гра — на GitHub Pages. Обидві компанії, як будь-який сайт, бачать твою IP-адресу; у таблицю вона не потрапляє. Їхні сервери можуть бути поза ЄС, зокрема в США.</p>
    <h3>Твої права</h3><p class="note">Можеш відкликати згоду, отримати копію своїх даних, виправити їх або видалити. Статистику видаляє кнопка на цьому екрані, решту — лист на адресу вище. Можна й поскаржитися до органу захисту даних своєї країни; у Польщі це UODO.</p>
    <p class="note" id="stId"></p>
   </div>
  </div>
  <div class="list" style="margin-top:0">
   <button class="mi s" id="stYes">Так, можна</button><button class="mi s" id="stNo">Ні, не треба</button>
   <button class="mi s" id="stDel" hidden>Видалити зібране про мене</button><button class="mi s" data-act="back" id="stBack" hidden>Назад</button>
  </div>`;
  sheet.append(scr);
  const link = document.createElement('button');
  link.className = 'mi s'; link.dataset.act = 'data'; link.textContent = 'Твої дані';
  const back = $('#menu [data-scr=settings] .list [data-act=back]');
  back ? back.before(link) : $('#menu [data-scr=settings] .list').append(link);

  const choice = () => get('burr-stats');        // 'yes' | 'no' | null
  const say = m => { $('#stMsg').textContent = m; };
  const paint = () => {
    const c = choice(), pid = get('burr-stats-id');
    $('#stYes').textContent = c === 'yes' ? 'Так, можна  ✓' : 'Так, можна';
    $('#stNo').textContent = c === 'no' ? 'Ні, не треба  ✓' : 'Ні, не треба';
    $('#stDel').hidden = !pid; $('#stBack').hidden = !c;
    $('#stId').textContent = pid ? 'Твій код гравця: ' + pid + '. Назви його в листі, якщо питатимеш про статистику.' : '';
  };
  const goBack = () => { paint(); $('#stBack').click(); };
  scr.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'stMore') { const f = $('#stFull'); f.hidden = !f.hidden; b.textContent = f.hidden ? 'Докладніше' : 'Коротше'; b.setAttribute('aria-expanded', String(!f.hidden)); }
    if (b.id === 'stYes') {
      const first = choice() !== 'yes';
      if (first && !(put('burr-stats', 'yes') && put('burr-stats-at', new Date().toISOString()))) { say('Цей браузер не дає зберегти відповідь, тож статистики не буде.'); return; }
      if (first) begin();
      goBack();
    }
    if (b.id === 'stNo') { put('burr-stats', 'no'); put('burr-stats-at', new Date().toISOString()); stop(); goBack(); }
    if (b.id === 'stDel') forget(true);
  });
  link.addEventListener('click', () => { say(''); paint(); });

  // ---- Видалення ----
  async function forget(loud) {
    const pid = get('burr-stats-forget') || get('burr-stats-id'); if (!pid) return;
    put('burr-stats', 'no'); put('burr-stats-at', new Date().toISOString()); stop();
    put('burr-stats-forget', pid); put('burr-stats-id', null); put('burr-stats-n', null); put('burr-stats-test', null);
    if (loud) { say('Видаляю…'); paint(); $('#stBack').focus(); }
    const ok = await post({ type: 'forget', pid });
    if (ok && get('burr-stats-forget') === pid) put('burr-stats-forget', null);
    if (loud) say(ok ? 'Готово: статистику про тебе видалено, нової не буде.' : 'Зараз не вийшло зв’язатися. Нового вже не надсилаємо, а старе гра видалить, коли відкриєш її знову.');
  }

  // ---- Збирання ----
  let S = null, timer = 0, seen = 0, dirty = false, sentAt = 0, fallsWas = 0, frames = 0, fpsT = 0, fpsN = 0, raf = 0, jumped = false;
  const input = kind => { seen = performance.now(); if (S && kind) S.input = kind; };
  addEventListener('keydown', () => input('клавіатура'), true); addEventListener('mousedown', () => input('клавіатура'), true); addEventListener('mousemove', () => input(''), true);
  // Стрибок через «Тест» — це вже не звичайне проходження: далі пишемо окремим сеансом із позначкою.
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#pause [data-sec], #toGate, #toHall, #stampAll, [data-stamp]')) { mark(true); }
    else if (jumped && e.target.closest && e.target.closest('[data-act="new"], [data-act="new!"]')) mark(false); }, true);
  const mark = on => { jumped = on; if (S) { put('burr-stats-test', on ? '1' : null); send(); fresh(); } };

  const ua = () => { const u = navigator.userAgent, os = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Mac OS/.test(u) ? 'macOS' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : '?';
    const b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '?'; return b + ', ' + os; };
  function fresh() {
    const v = document.querySelector('.ver');
    S = { type: 'play', pid: get('burr-stats-id'), sid: uid(), seq: 0, visit: 0, version: v ? v.textContent : '', test: jumped ? 1 : 0, sec: 0, time: {}, falls: {}, lantern: '', stamps: 0, done: 0, input: '', device: ua(), fps: 0 };
    fallsWas = +$('#falls').textContent || 0; fpsT = fpsN = 0; dirty = true;
  }
  const playing = () => !document.hidden && !document.body.classList.contains('menu') && !$('#pause').classList.contains('show');
  const padBusy = () => navigator.getGamepads && [...navigator.getGamepads()].some(p => p && (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > .4)));
  function tick() {
    if (!S) return;
    if (padBusy()) input('геймпад');
    const now = performance.now();
    if (S.seq && now - seen > 18e5) { send(); fresh(); return; }          // пауза понад пів години — новий сеанс, коли гравець повернеться
    const f = +$('#falls').textContent || 0, n = +(/\d+/.exec($('#secName').textContent) || [0])[0];
    if (!playing() || now - seen > 6e4 || !n) { fallsWas = f; if (now - sentAt > 6e4) send(); return; }   // відійшов від гри — час не рахуємо
    if (!S.visit) { S.visit = (+get('burr-stats-n') || 0) + 1; put('burr-stats-n', S.visit); }
    const moved = n !== S.sec; S.sec = n;
    S.time[n] = (S.time[n] || 0) + 1;
    if (f > fallsWas) S.falls[n] = (S.falls[n] || 0) + f - fallsWas;
    fallsWas = f;
    const sv = json('bug-save-' + (get('bug-slot') || 1)) || {}, tr = json('bug-trinkets') || {};
    S.lantern = sv.cp && sv.cp.name ? String(sv.cp.name) : '';
    S.stamps = ['stampBody', 'stampWater', 'stampMind'].filter(k => tr[k]).length; S.done = sv.done ? 1 : 0;
    fpsT++; fpsN += frames; S.fps = Math.round(fpsN / fpsT);
    dirty = true;
    if (moved || now - sentAt > 6e4) send();
  }
  function send(last) {
    if (!S || !dirty || !S.visit) return;
    S.seq++; dirty = false; sentAt = performance.now();
    const o = JSON.parse(JSON.stringify(S)), key = o.sid + ':' + o.seq;
    put('burr-stats-last', JSON.stringify(o));                    // знімок накопичувальний: якщо не дійде, наступний його замінить
    post(o, last).then(ok => { const l = json('burr-stats-last'); if (ok && l && l.sid + ':' + l.seq === key) put('burr-stats-last', null); });
  }
  const count = () => { frames++; raf = requestAnimationFrame(count); };
  function begin() {
    if (S || choice() !== 'yes') return;
    const pend = get('burr-stats-forget'); if (pend) post({ type: 'forget', pid: pend }).then(ok => ok && put('burr-stats-forget', null));
    if (!get('burr-stats-id')) put('burr-stats-id', uid());
    const l = json('burr-stats-last'); if (l && l.pid === get('burr-stats-id')) post(l).then(ok => { const m = json('burr-stats-last'); if (ok && m && m.sid === l.sid && m.seq === l.seq) put('burr-stats-last', null); });
    jumped = jumped || get('burr-stats-test') === '1';
    fresh(); seen = performance.now(); raf = requestAnimationFrame(count);
    timer = setInterval(() => { tick(); frames = 0; }, 1000);
  }
  function stop() { clearInterval(timer); cancelAnimationFrame(raf); S = null; put('burr-stats-last', null); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); });
  addEventListener('pagehide', () => send(true));
  // Відповідь могли змінити в іншій вкладці.
  addEventListener('storage', e => { if (e.key === 'burr-stats') { choice() === 'yes' ? begin() : stop(); paint(); } });

  // ---- Запуск ----
  paint();
  if (choice() === 'yes') begin();
  else {
    if (get('burr-stats-forget')) forget(false);
    if (choice() === null) {
      // Питаємо один раз за відкриття: одразу на головному екрані або після «Перед початком».
      const ask = () => { link.click(); };
      const onTitle = () => $('#menu .scr.on') && $('#menu .scr.on').dataset.scr === 'title';
      if (onTitle()) ask();
      else { const t = setInterval(() => { if (!menu.classList.contains('show')) return clearInterval(t); if (onTitle()) { clearInterval(t); ask(); } }, 150); }
    }
  }
})();
