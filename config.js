// Налаштування альфи.
// feedback — адреса скрипта Google Таблиці, куди гра надсилає відгуки й статистику. Як її отримати: server/README.md.
//            Поки порожньо, кнопка у формі відгуку копіює текст замість надсилати, а статистики немає.
// contact  — пошта, на яку гравець може написати про свої дані. Поки порожньо, статистика вимкнена: без контакту збирати її не можна.
// owner    — хто відповідає за дані.
window.BURR = { feedback: '', contact: '', owner: 'Mumble Jam' };

// Статистика (stats.js) вантажиться вже після гри, тож зламати чи сповільнити запуск не може.
(() => { const t = setInterval(() => { if(!window.__READY) return; clearInterval(t);
  const s = document.createElement('script'); s.src = 'stats.js'; document.body.append(s); }, 300); })();
