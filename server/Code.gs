// Burr: приймає відгуки й статистику з гри та складає їх у цю таблицю.
// Аркуші створюються самі: «Відгуки», «Сеанси» (сирі дані), «Підсумок» (рахується сам).
var KEEP_DAYS = 180;      // скільки зберігати статистику; те саме число стоїть у stats.js
var MAX_ROWS = 20000;
var SECS = ['Підніжжя', 'Залізний пояс', 'Протяг', 'Розвилка', 'Вокзал', 'Цех тіла', 'Водолікарня', 'Цех розуму', 'Білий вокзал', 'Нетрі', 'Вулик'];
var FB = [['Коли'], ['Про що', 'kind'], ['Текст', 'text'], ['Ім’я', 'name'], ['Ділянка', 'section'], ['Ліхтар', 'lantern'], ['Грав', 'played'], ['Пройшов', 'done'], ['Налаштування', 'settings'], ['Керування', 'input'], ['Кадрів/с', 'fps'], ['Браузер', 'browser'], ['Екран', 'screen'], ['Версія', 'version'], ['Код гравця', 'who'], ['id', 'id']];
var HEAD = ['Гравець', 'Сеанс', '№ знімка', 'Початок', 'Останній сигнал', 'Візит', 'Версія', 'Через «Тест»', 'Хвилин', 'Остання ділянка', 'Ліхтар', 'Печаток', 'Пройшов', 'Падінь', 'Керування', 'Пристрій', 'Кадрів/с']
  .concat(SECS.map(function (s, i) { return 'хв ' + (i + 1); }), SECS.map(function (s, i) { return 'падінь ' + (i + 1); }));
var T0 = 17, F0 = T0 + SECS.length;

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var o = JSON.parse(e.postData.contents);
    lock.waitLock(15000);
    if (o.type === 'play') play_(o);
    else if (o.type === 'forget') forget_(o);
    else if (o.text) feedback_(o);
    else return out_(false);
    return out_(true);
  } catch (err) { console.error(err); return out_(false); }
  finally { lock.releaseLock(); }
}
function out_(ok) { return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON); }
function onOpen() { SpreadsheetApp.getUi().createMenu('Burr').addItem('Перерахувати підсумок', 'refresh').addToUi(); }

function sheet_(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); if (head) { s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); s.setFrozenRows(1); } }
  return s;
}
// Текст від гравця не має стати формулою.
function txt_(v, n) { v = String(v === undefined || v === null ? '' : v).slice(0, n || 80); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function num_(v, max) { v = Number(v); return isFinite(v) && v > 0 ? Math.min(v, max) : 0; }
function rows_(s, w) { var n = s.getLastRow() - 1; return n > 0 ? s.getRange(2, 1, n, w).getValues() : []; }

function feedback_(o) {
  var s = sheet_('Відгуки', FB.map(function (c) { return c[0]; })), id = txt_(o.id, 40);
  if (id && rows_(s, FB.length).some(function (r) { return r[FB.length - 1] === id; })) return;
  s.appendRow(FB.map(function (c) { return c[1] ? txt_(o[c[1]], c[1] === 'text' ? 3000 : 120) : new Date(); }));
}

function play_(o) {
  if (!/^[\w-]{20,40}$/.test(o.pid) || !/^[\w-]{20,40}$/.test(o.sid)) throw new Error('bad id');
  var s = sheet_('Сеанси', HEAD), all = rows_(s, 4), at = -1, now = new Date(), seq = num_(o.seq, 1e6);
  for (var i = all.length - 1; i >= 0; i--) if (all[i][1] === o.sid) { at = i; break; }
  if (at >= 0 && (all[at][0] !== o.pid || all[at][2] >= seq)) return;   // старіший знімок прийшов пізніше
  if (at < 0 && all.length >= MAX_ROWS) throw new Error('full');
  var time = SECS.map(function (_, i) { return num_((o.time || {})[i + 1], 86400) / 60; });
  var falls = SECS.map(function (_, i) { return Math.round(num_((o.falls || {})[i + 1], 9999)); });
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); }, r1 = function (x) { return Math.round(x * 10) / 10; };
  var row = [o.pid, o.sid, seq, at < 0 ? now : all[at][3], now, num_(o.visit, 9999), txt_(o.version, 30), o.test ? 1 : 0, r1(sum(time)), num_(o.sec, SECS.length), txt_(o.lantern, 40), num_(o.stamps, 3), o.done ? 1 : 0, sum(falls), txt_(o.input, 20), txt_(o.device, 40), Math.round(num_(o.fps, 500))].concat(time.map(r1), falls);
  s.getRange(at < 0 ? s.getLastRow() + 1 : at + 2, 1, 1, row.length).setValues([row]);
  var c = CacheService.getScriptCache();
  if (!c.get('purge')) { c.put('purge', '1', 21600); purge_(s); }
  if (!c.get('sum')) { c.put('sum', '1', 300); refresh(); }
}

function drop_(s, test) { var a = rows_(s, 5); for (var i = a.length - 1; i >= 0; i--) if (test(a[i])) s.deleteRow(i + 2); }
function purge_(s) { var old = Date.now() - KEEP_DAYS * 864e5; drop_(s, function (r) { return r[4] && new Date(r[4]).getTime() < old; }); }
function forget_(o) {
  if (!/^[\w-]{20,40}$/.test(o.pid)) throw new Error('bad id');
  drop_(sheet_('Сеанси', HEAD), function (r) { return r[0] === o.pid; });
  refresh();
}
// Раз на добу, щоб старе стиралося, навіть коли ніхто не грає. Запусти setup один раз (server/README.md).
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'daily') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(4).create();
  sheet_('Відгуки', FB.map(function (c) { return c[0]; })); sheet_('Сеанси', HEAD); refresh();
}
function daily() { purge_(sheet_('Сеанси', HEAD)); refresh(); }

function refresh() {
  var t = summary_(rows_(sheet_('Сеанси', HEAD), HEAD.length)), s = sheet_('Підсумок');
  s.clear(); s.getRange(1, 1, t.length, t[0].length).setValues(t);
  s.getRange(1, 1, t.length, 1).setFontWeight('bold'); s.getRange(9, 1, 1, t[0].length).setFontWeight('bold');
  s.setColumnWidth(1, 300);
}
function median_(a) { if (!a.length) return 0; a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return Math.round((a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) * 10) / 10; }
function summary_(rows) {
  var P = {};
  rows.forEach(function (r) {
    if (r[7]) return;                                    // стрибки через «Тест» не рахуємо
    var p = P[r[0]] || (P[r[0]] = { visits: 0, min: 0, done: 0, at: 0, last: 0, t: SECS.map(function () { return 0; }), f: SECS.map(function () { return 0; }) });
    p.visits++; p.min += r[8]; p.done = p.done || r[12];
    var w = new Date(r[4]).getTime(); if (w >= p.at) { p.at = w; p.last = r[9]; }
    SECS.forEach(function (_, i) { p.t[i] += r[T0 + i]; p.f[i] += r[F0 + i]; });
  });
  var L = Object.keys(P).map(function (k) { return P[k]; }), n = L.length;
  var of = function (k) { return n ? k + ' із ' + n + ' (' + Math.round(k / n * 100) + '%)' : '—'; }, cnt = function (f) { return L.filter(f).length; };
  var pad = function (a) { while (a.length < 6) a.push(''); return a; };
  var past = function (p) { return p.t.slice(5).some(function (x) { return x > 0; }); };
  var out = [['Оновлено', new Date()], ['Гравців, що погодилися на статистику', n], ['Повернулися ще раз', of(cnt(function (p) { return p.visits > 1; }))], ['Пройшли далі вокзалу', of(cnt(past))], ['Пройшли до кінця', of(cnt(function (p) { return p.done; }))], ['Скільки грав типовий гравець, хв', median_(L.map(function (p) { return p.min; }))], ['Не потрапили сюди', 'ті, хто відмовився, і сеанси через «Тест»'], [''], ['Ділянка', 'Дійшли', 'Частка', 'Хвилин (медіана)', 'Падінь (медіана)', 'Зупинилися тут']];
  SECS.forEach(function (name, i) {
    var a = L.filter(function (p) { return p.t[i] > 0; });
    out.push([(i + 1) + '. ' + name, a.length, n ? Math.round(a.length / n * 100) + '%' : '—', median_(a.map(function (p) { return p.t[i]; })), median_(a.map(function (p) { return p.f[i]; })), cnt(function (p) { return p.last === i + 1 && !p.done; })]);
  });
  out.push(['Цехи 6–8 можна проходити в будь-якому порядку, тож там числа можуть не спадати.']);
  return out.map(pad);
}
