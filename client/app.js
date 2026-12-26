'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const screenEl = $('#screen'), dock = $('#dock');
const tg = window.Telegram?.WebApp;
const channel = 'https://t.me/KHAB_AUTO';
const path = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  external: 'M6 18 18 6M7 6h11v11',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  heart: 'M20.8 4.9a5.5 5.5 0 0 0-7.8 0L12 6l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.5l8.8-8.8a5.5 5.5 0 0 0 0-7.8Z',
  cars: 'M3 11 5.3 5.8Q5.7 5 7 5h10q1.3 0 1.7.8L21 11v7h-2v2h-2v-2H7v2H5v-2H3zM3 11h18M6 14.5h2m8 0h2',
  request: 'M3 4h18v13H10l-5 4v-4H3zm4 5h10M7 12.5h6',
  send: 'M21 3 3 10.5l7 3 3 7.5 8-18Zm0 0L10 13.5',
  sort: 'M7 20V4M3 8l4-4 4 4m6-4v16m-4-4 4 4 4-4',
  bot: 'M4 7h16v12H4zM12 7V3m-1 0h2M8.5 12v2m7-2v2M2 11v4m20-4v4',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  photo: 'M2 4h20v16H2zM3 18l7-7 4 4 3-3 5 5M16 8h1',
  check: 'M4 12l5 5L20 6'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path[name]}"/></svg>`;
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const rub = n => num(n) + '\u00a0₽';
const nameCase = str => String(str).replace(/[A-Z]{4,}/g, x => x[0] + x.slice(1).toLowerCase());
const model = c => nameCase(c.make) + ' ' + nameCase(c.model);
const title = c => model(c) + (c.year ? ', ' + c.year : '');
const post = c => channel + '/' + c.id;
const username = v => typeof v === 'string' && /^@?[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(v) ? v.replace(/^@/, '') : '';
const calculated = c => /^\d{2}\.\d{2}\.\d{4}$/.test(c.calculated) ? `<span class="calculated">Расчёт от ${esc(c.calculated)}</span>` : '';
const isPositive = n => Number.isSafeInteger(n) && n > 0;
const photoOK = src => typeof src === 'string' && /^(?:\.\/)?cars\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|webp|png)$/i.test(src);
const storageKey = 'khab-auto-favorites-v1';
const filter = { make: '', limit: '', sort: '' };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let cars = [], manager = '', bot = '', updated = '', available = false;
let favorites = new Set(), toastTimer;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) favorites = new Set(saved.filter(isPositive));
} catch { /* Some WebViews disable persistent storage. */ }

function notify(message) {
  clearTimeout(toastTimer);
  $('#notice').textContent = message;
  toastTimer = setTimeout(() => { $('#notice').textContent = ''; }, 2600);
}
function safeTelegram(method, ...args) {
  try { tg?.[method]?.(...args); } catch { /* Older Telegram clients. */ }
}
function setTheme() {
  document.documentElement.dataset.theme = tg?.colorScheme === 'light' && tg?.platform !== 'unknown' ? 'light' : 'dark';
  const color = getComputedStyle(document.body).getPropertyValue('--bg').trim();
  $('meta[name=theme-color]').content = color;
  if (tg?.isVersionAtLeast?.('6.9')) {
    safeTelegram('setHeaderColor', color);
    safeTelegram('setBackgroundColor', color);
  }
}
function link(href, body, cls = '') {
  return `<a href="${esc(href)}" class="${cls}" rel="noopener noreferrer" target="_blank">${body}</a>`;
}
function buttons(page) {
  $('#links').innerHTML = (bot && page !== 'detail' ? link('https://t.me/' + bot, icon('bot') + 'Бот') : '')
    + link(channel, icon('send') + 'Канал');
}
function view() {
  const p = new URLSearchParams(location.search);
  const id = Number(p.get('car'));
  const c = cars.find(item => item.id === id);
  const mode = p.get('screen');
  if (mode === 'request') return {page: 'request', c, missing: !!id && !c};
  if (mode === 'saved') return {page: 'saved'};
  if (id) return {page: c ? 'detail' : 'missing', c};
  return {page: 'catalog'};
}
function navigate(query = '') {
  const target = location.pathname + query;
  if (location.pathname + location.search === target) { scrollTo(0, 0); return; }
  history.replaceState({...history.state, y: scrollY}, '');
  history.pushState({inside: true}, '', target);
  render();
}
function back() {
  if (history.state?.inside) return history.back();
  const {page, c} = view();
  history.replaceState({}, '', location.pathname + (page === 'request' && c ? '?car=' + c.id : ''));
  render();
}
function nav(page) {
  const entries = [['catalog', 'cars', 'Каталог', ''], ['saved', 'heart', 'Избранное', '?screen=saved'], ['request', 'request', 'Подбор', '?screen=request']];
  const count = cars.filter(c => favorites.has(c.id)).length;
  dock.innerHTML = entries.map(([key, glyph, label, url]) => `<button data-go="${url}" ${key === page ? 'aria-current="page"' : ''}>
    <span>${icon(glyph)}${key === 'saved' && count ? `<small>${count}</small>` : ''}</span>${label}</button>`).join('');
  dock.className = 'tabs';
  dock.hidden = false;
}
function heart(c) {
  const on = favorites.has(c.id);
  const text = (on ? 'Удалить из избранного' : 'Добавить в избранное') + ' · ' + title(c);
  return `<button class="favorite" data-favorite="${c.id}" aria-pressed="${on}" aria-label="${esc(text)}">${icon('heart')}</button>`;
}
function toggleFavorite(id, button) {
  const c = cars.find(item => item.id === id);
  if (!c) return;
  favorites.has(id) ? favorites.delete(id) : favorites.add(id);
  try { localStorage.setItem(storageKey, JSON.stringify([...favorites])); }
  catch { notify('Избранное сохранится, пока открыто приложение'); }
  const {page} = view();
  if (page === 'saved') {
    refreshList(true);
  } else {
    button.outerHTML = heart(c);
    $('button[data-favorite="' + id + '"]')?.focus({preventScroll: true});
  }
  if (page !== 'detail') nav(page);
}
function compare(c) {
  if (!Array.isArray(c.drom)) return null;
  const offers = new Map();
  for (const ad of c.drom) {
    const match = /^https:\/\/auto\.drom\.ru\/[a-z0-9_-]+\/[a-z0-9_-]+\/[a-z0-9_-]+\/([1-9]\d{4,11})\.html$/.exec(ad?.url);
    if (match && isPositive(ad.price) && typeof ad.city === 'string' && /^[А-ЯЁа-яё -]{2,58}$/.test(ad.city)) offers.set(match[1], ad);
  }
  const rows = [...offers.values()].sort((a, b) => a.price - b.price).slice(0, 2);
  return rows.length === 2 && rows[0].price > c.price ? {rows, diff: rows[0].price - c.price} : null;
}
function saving(pair) {
  return pair ? `<div class="saving"><span>У нас дешевле${pair.rows[0].price === pair.rows[1].price ? '' : ' минимум'} на <b>${rub(pair.diff)}</b></span><small>По двум объявлениям на Дроме</small></div>` : '';
}
function specs(c) {
  return [
    ['Пробег', Number.isSafeInteger(c.mileage) && c.mileage >= 0 ? num(c.mileage) + ' км' : ''],
    ['Двигатель', c.engine ? String(c.engine).replace('.', ',') + ' л' : ''],
    ['Мощность', c.power ? c.power + ' л. с.' : ''],
    ['Привод', c.drive], ['Коробка', c.transmission], ['Топливо', c.fuel],
    ['Оценка', c.grade], ['Комплектация', c.trim]
  ].filter(([, value]) => value);
}
function pic(c, i, lazy = true) {
  const img = c.photos[i];
  return `<div class="frame">${img ? `<img src="${esc(img)}" alt="${esc(title(c))}, фото ${i+1}" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">` : ''}
    <span class="photo-fallback" ${img ? 'hidden' : ''}>${icon('photo')}Фото в канале</span></div>`;
}
function card(c, i) {
  return `<article class="card">
    <div class="cover">${pic(c, 0, i > 1)}${calculated(c)}${heart(c)}</div>
    <div class="summary">
      <h2><a href="?car=${c.id}" data-go="?car=${c.id}">${esc(model(c))}${c.year ? ` <span>${esc(c.year)}</span>` : ''}</a></h2>
      <p class="spec-line">${esc(specs(c).slice(0, 4).map(([, value]) => value).join(' · '))}</p>
      <div class="price">≈ ${rub(c.price)}<span>${icon('arrow')}</span></div>
      ${saving(compare(c))}
    </div>
  </article>`;
}
function options(pairs, current) {
  return pairs.map(([key, label]) => `<option value="${esc(key)}" ${String(key) === String(current) ? 'selected' : ''}>${esc(label)}</option>`).join('');
}
function filters() {
  const makes = [...new Set(cars.map(c => c.make))].sort().map(m => [m, nameCase(m)]);
  const limits = [700, 800, 900, 1000, 1200, 1300, 1500, 1800, 2000, 2500, 3000].map(v => [v*1000, v < 1000 ? 'До ' + v + ' тыс. ₽' : 'До ' + String(v / 1000).replace('.', ',') + ' млн ₽']);
  return `<div class="filters">
    <label><select aria-label="Марка" data-filter="make">${options([['','Все марки'], ...makes], filter.make)}</select>${icon('down')}</label>
    <label><select aria-label="Максимальная цена" data-filter="limit">${options([['','Бюджет'], ...limits], filter.limit)}</select>${icon('down')}</label>
    <label class="sort">${icon('sort')}<select aria-label="Сортировка" data-filter="sort">${options([['','Сначала новые'],['asc','Сначала дешевле'],['desc','Сначала дороже']], filter.sort)}</select></label>
  </div>`;
}
function empty(titleText, text, action) {
  return `<div class="empty"><h2>${titleText}</h2><p>${text}</p>${action}</div>`;
}
function refreshList(saved) {
  let list = cars.filter(c => saved ? favorites.has(c.id) :
    (!filter.make || c.make === filter.make) && (!filter.limit || c.price <= Number(filter.limit)));
  if (!saved && filter.sort) list.sort((a, b) => (filter.sort === 'asc' ? 1 : -1) * (a.price - b.price));
  const target = $('#results');
  if (list.length) {
    target.innerHTML = `<div class="cars">${list.map(card).join('')}</div>`;
  } else if (!cars.length) {
    target.innerHTML = empty('Пока нет расчётов', 'Можно сразу обсудить с менеджером, какую машину вы ищете.', '<button class="cta" data-go="?screen=request">Перейти к подбору</button>');
  } else if (saved) {
    target.innerHTML = empty('Здесь будут ваши авто', 'Нажмите на сердце в каталоге, чтобы вернуться к расчёту на этом устройстве.', '<button class="cta" data-go="">Открыть каталог</button>');
  } else {
    target.innerHTML = empty('Совпадений нет', 'Измените марку или увеличьте бюджет.', '<button class="cta" data-action="reset">Сбросить фильтры</button>');
  }
  if (!saved) {
    for (const el of document.querySelectorAll('[data-filter]')) el.closest('label').classList.toggle('selected', !!el.value);
    $('#reset').hidden = !(filter.make || filter.limit || filter.sort);
    $('#total').textContent = 'Найдено ' + list.length;
  }
}
function catalog(saved) {
  screenEl.innerHTML = `<div class="intro">
    <h1>${saved ? 'Избранное' : 'Авто из Японии'}</h1>
    <p>Примеры расчётов до Владивостока</p>
  </div>
  ${saved ? '' : filters() + '<div class="meta"><span id="total" role="status"></span><button id="reset" data-action="reset" hidden>Сбросить</button></div>'}
  <div id="results"></div>
  <p class="fine">Авто уже проданы на аукционе. Стоимость похожей машины зависит от курса и результата торгов.${updated ? ' Обновлено ' + esc(updated) + '.' : ''}</p>`;
  refreshList(saved);
  nav(saved ? 'saved' : 'catalog');
}

const backBtn = `<button class="back" data-action="back">${icon('back')}Назад</button>`;
function detail(c) {
  const pair = compare(c), n = c.photos.length;
  const secondary = pair ? `<section class="comparison">${saving(pair)}
    ${pair.rows.map(ad => link(ad.url, `<span>${esc(ad.city)}</span><b>${rub(ad.price)}</b>${icon('external')}`)).join('')}
  </section>` : '';
  screenEl.innerHTML = `<div class="detail">
    ${backBtn}
    <div class="gallery">
      <div class="track" aria-label="Фотографии автомобиля" tabindex="0">
        ${n ? c.photos.map((_, i) => pic(c, i, i > 1)).join('') : pic(c, 0)}
      </div>
      ${calculated(c)}${heart(c)}
      ${n > 1 ? `<button class="prev" aria-label="Предыдущее фото">${icon('left')}</button><button class="next" aria-label="Следующее фото">${icon('right')}</button><span class="counter" aria-live="polite">1 / ${n}</span>` : ''}
    </div>
    <div class="info">
      <h1>${esc(title(c))}</h1>
      <div class="price">≈ ${rub(c.price)}</div>
      <p>До Владивостока · Пример по проданному авто</p>
      ${secondary}
      <dl>${specs(c).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${bot ? link('https://t.me/' + bot + '?start=calc_' + c.id, icon('bot') + 'Рассчитать в боте', 'cta calculate') : ''}
      ${link(post(c), 'Пост в канале' + icon('external'), 'post')}
      <p class="fine">Итоговая цена похожего авто зависит от курса и результата торгов.</p>
    </div>
  </div>`;
  if (n > 1) {
    const track = $('.track'), counter = $('.counter');
    const index = () => Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / track.clientWidth)));
    const move = step => track.scrollTo({left: ((index() + step + n) % n) * track.clientWidth, behavior: reducedMotion.matches ? 'auto' : 'smooth'});
    track.onscroll = () => {
      const text = `${index() + 1} / ${n}`;
      if (counter.textContent !== text) counter.textContent = text;
    };
    $('.prev').onclick = () => move(-1);
    $('.next').onclick = () => move(1);
  }
  dock.className = 'sticky';
  dock.innerHTML = `<button class="cta" data-go="?screen=request&amp;car=${c.id}">Подобрать похожую ${icon('arrow')}</button>`;
  dock.hidden = false;
}
const drafts = new Map();
function request(c, missing) {
  const key = c?.id || 0;
  const old = drafts.get(key) || { model: c ? model(c) : '', budget: c ? num(c.price) : filter.limit ? num(filter.limit) : '', city: '', details: '' };
  const origin = c ? `<a class="origin" href="?car=${c.id}" data-go="?car=${c.id}">${pic(c, 0)}<span>Пример из каталога<b>${esc(title(c))}</b></span>${icon('right')}</a>` : '';
  screenEl.innerHTML = `<div class="request">
    ${backBtn}
    <h1>Подбор авто</h1>
    <p>Укажите, что для вас важно. Менеджер обсудит с вами варианты в Telegram.</p>
    ${missing ? '<p class="warn">Этот расчёт уже выбыл из каталога. Впишите модель вручную.</p>' : ''}
    ${origin}
    <form id="lead" autocomplete="off">
      <label>Марка и модель<input name="model" maxlength="70" placeholder="Например, Toyota Corolla" value="${esc(old.model)}"></label>
      <label>Бюджет до Владивостока, ₽<input name="budget" type="text" inputmode="numeric" maxlength="12" placeholder="Можно указать позже" value="${esc(old.budget)}"></label>
      <label>Ваш город<input name="city" maxlength="52" placeholder="Для расчёта доставки" value="${esc(old.city)}"></label>
      <label>Пожелания<textarea name="details" rows="3" maxlength="380" placeholder="Год, пробег, привод, комплектация">${esc(old.details)}</textarea></label>
      <details>
        <summary>Текст сообщения</summary>
        <p id="draft"></p>
        <button type="button" id="copy">${icon('copy')}Скопировать</button>
      </details>
      <p class="fine">${manager ? 'Откроется чат с @' + esc(manager) + '. Вы сможете изменить текст и сами нажмёте «Отправить».' : 'Скопируйте сообщение и выберите контакт менеджера в описании канала.'}</p>
      ${manager ? `<a class="cta" id="send" target="_blank" rel="noopener noreferrer">Написать менеджеру ${icon('send')}</a>` : link(channel, 'Открыть канал', 'cta')}
    </form>
  </div>`;
  const form = $('#lead'), budget = form.elements.budget, draft = $('#draft'), send = $('#send');
  function update() {
    const values = Object.fromEntries(new FormData(form));
    drafts.set(key, values);
    const lines = ['Здравствуйте! Хочу подобрать авто из Японии.'];
    if (values.model.trim()) lines.push('Модель — ' + values.model.trim());
    if (values.budget) lines.push('Бюджет с доставкой во Владивосток — ' + values.budget + ' ₽');
    if (values.city.trim()) lines.push('Город — ' + values.city.trim());
    if (values.details.trim()) lines.push(values.details.trim());
    if (c) lines.push('Пример — ' + title(c) + ', ≈ ' + rub(c.price) + '\n' + post(c));
    draft.textContent = lines.join('\n');
    if (send) send.href = 'https://t.me/' + manager + '?text=' + encodeURIComponent(draft.textContent);
  }
  form.oninput = event => {
    if (event.target === budget) {
      const digits = budget.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
      budget.value = digits ? num(digits) : '';
    }
    update();
  };
  form.onsubmit = event => { event.preventDefault(); };
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(draft.textContent); notify('Скопировано'); }
    catch { const range = document.createRange(); range.selectNodeContents(draft); getSelection().removeAllRanges(); getSelection().addRange(range); notify('Выделили текст для копирования'); }
  };
  update();
  if (c) dock.hidden = true;
  else nav('request');
}
function render(y = 0) {
  if (!available) return;
  const {page, c, missing} = view();
  buttons(page);
  if (tg?.BackButton && tg?.isVersionAtLeast?.('6.1')) page === 'catalog' ? tg.BackButton.hide() : tg.BackButton.show();
  if (page === 'detail') detail(c);
  else if (page === 'request') request(c, missing);
  else if (page === 'missing') {
    screenEl.innerHTML = empty('Расчёт больше не в каталоге', 'Посмотрите свежие примеры или обсудите подбор с менеджером.', '<button class="cta" data-go="">К каталогу</button>');
    nav('catalog');
  } else catalog(page === 'saved');
  screenEl.focus({preventScroll: true});
  scrollTo(0, y);
}
document.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
  const el = event.target.closest('a,button');
  if (!el) return;
  if (el.id === 'home') {
    if (available) navigate();
    else load();
  } else if (el.dataset.go !== undefined) {
    event.preventDefault();
    navigate(el.dataset.go);
  } else if (el.dataset.favorite) toggleFavorite(Number(el.dataset.favorite), el);
  else if (el.dataset.action === 'back') back();
  else if (el.dataset.action === 'retry') load();
  else if (el.dataset.action === 'reset') { Object.assign(filter, { make: '', limit: '', sort: '' }); render(); }
  else if (el.tagName === 'A' && tg?.platform && tg.platform !== 'unknown' && tg.isVersionAtLeast?.('6.1')) {
    try {
      if (el.href.startsWith('https://t.me/')) tg.openTelegramLink(el.href);
      else tg.openLink(el.href);
      event.preventDefault();
    } catch { /* Keep working as an ordinary link. */ }
  }
});
document.addEventListener('change', event => {
  const key = event.target.dataset.filter;
  if (key) { filter[key] = event.target.value; refreshList(false); }
});
document.addEventListener('error', event => {
  const img = event.target;
  if (img.tagName !== 'IMG') return;
  img.hidden = true;
  if (img.nextElementSibling) img.nextElementSibling.hidden = false;
}, true);
window.addEventListener('popstate', event => render(event.state?.y || 0));
history.scrollRestoration = 'manual';
async function load() {
  screenEl.innerHTML = '<div class="loading" role="status">Загружаем расчёты…</div>';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('./catalog.json', {cache:'no-store', signal: controller.signal});
    if (!res.ok) throw new Error('Missing catalog');
    const data = await res.json();
    if (!Array.isArray(data.cars)) throw new Error('Invalid catalog');
    manager = username(data.manager);
    bot = username(data.bot);
    updated = typeof data.updated === 'string' ? data.updated : '';
    cars = data.cars.filter(c => isPositive(c?.id) && isPositive(c.price) && c.make && c.model)
      .map(c => ({...c, photos: Array.isArray(c.photos) ? c.photos.filter(photoOK) : []}));
    available = true;
    render();
  } catch {
    available = false;
    dock.hidden = true;
    screenEl.innerHTML = empty('Не удалось загрузить каталог', 'Проверьте подключение или посмотрите расчёты в канале KHAB AUTO.', '<button class="cta" data-action="retry">Попробовать ещё раз</button>');
  } finally { clearTimeout(timer); }
}
setTheme();
safeTelegram('onEvent', 'themeChanged', setTheme);
safeTelegram('ready');
safeTelegram('expand');
if (tg?.isVersionAtLeast?.('6.1')) tg.BackButton?.onClick(back);
const initial = new URLSearchParams(location.search);
if (!initial.has('car') && !initial.has('screen')) {
  const start = tg?.initDataUnsafe?.start_param || initial.get('tgWebAppStartParam') || initial.get('startapp') || '';
  const car = /^car_(\d{1,11})$/.exec(start);
  if (car || start === 'request') history.replaceState({}, '', location.pathname + (car ? '?car=' + car[1] : '?screen=request'));
}
load();

