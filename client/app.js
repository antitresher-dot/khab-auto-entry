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
  account: 'M16.2 7a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 1 1 8.4 0ZM4 21v-1.5c0-3.5 3-5.5 8-5.5s8 2 8 5.5V21Z',
  refresh: 'M20 10a8 8 0 1 0-1.2 6.5M20 4v6h-6',
  people: 'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2.5 20a7.5 5.5 0 0 1 15 0M20 6v6m-3-3h6',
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
const validPost = value => /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647;
function postPhotoOK(src) {
  if (photoOK(src)) return true;
  const prefix = 'data:image/webp;base64,';
  if (typeof src !== 'string' || !src.startsWith(prefix)) return false;
  const bytes = src.slice(prefix.length);
  if (bytes.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(bytes)) return false;
  try {
    const header = atob(bytes.slice(0,16));
    return header.startsWith('RIFF') && header.slice(8,12) === 'WEBP';
  } catch { return false; }
}
const storageKey = 'khab-auto-favorites-v1';
const filter = { make: '', limit: '', sort: '', grade: '', mileage: '' };
const sorts = [['','Сначала новые'],['saving','По выгоде'],['grade','По оценке'],['asc','Сначала дешевле'],['desc','Сначала дороже']];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let cars = [], manager = '', bot = '', updated = '', available = false;
// A post can be published before the next catalogue snapshot. Keep only its
// selected card in memory and never include it in catalogue filters or totals.
let selectedPost = null, pendingPost = null;
const findCar = id => cars.find(c => c.id === id) || (selectedPost?.id === id ? selectedPost : null);
const savedCars = () => {
  const list = cars.filter(c => favorites.has(c.id));
  if (selectedPost && favorites.has(selectedPost.id) && !list.some(c => c.id === selectedPost.id)) list.unshift(selectedPost);
  return list;
};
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
  const id = validPost(p.get('car')) ? Number(p.get('car')) : null;
  const c = findCar(id);
  const mode = p.get('screen');
  if (mode === 'saved' || mode === 'cabinet') return {page: mode};
  if (id && !c) return {page: 'missing', id};
  if (mode === 'request') return {page: 'request', c};
  if (c) return {page: 'detail', c};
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
  const entries = [['catalog', 'cars', 'Каталог', ''], ['saved', 'heart', 'Избранное', '?screen=saved'],
    ['request', 'request', 'Подбор', '?screen=request'], ['cabinet', 'account', 'Кабинет', '?screen=cabinet']];
  const count = savedCars().length;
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
  const c = findCar(id);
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
function gradeScore(c) {
  const s = String(c.grade ?? '').trim().replace(',', '.');
  return /^[1-6](?:\.\d+)?$/.test(s) ? Number(s) : -1;
}
function distance(c) {
  return Number.isSafeInteger(c.mileage) && c.mileage >= 0 ? c.mileage : Infinity;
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
  const attrs = specs(c).slice(0, 4).map(([, value]) => value);
  if (c.grade) attrs.unshift('Оценка ' + String(c.grade).replace('.', ','));
  return `<article class="card">
    <div class="cover">${pic(c, 0, i > 1)}${calculated(c)}${heart(c)}</div>
    <div class="summary">
      <h2><a href="?car=${c.id}" data-go="?car=${c.id}">${esc(model(c))}${c.year ? ` <span>${esc(c.year)}</span>` : ''}</a></h2>
      <p class="spec-line">${esc(attrs.slice(0, 4).join(' · '))}</p>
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
  const grades = [3,3.5,4,4.5,5].map(v => [v, 'Оценка от ' + String(v).replace('.', ',')]);
  const kms = [30,50,70,100,120,150,180].map(v => [v*1000, 'До ' + v + ' тыс. км']);
  return `<div class="filters">
    <label><select aria-label="Марка" data-filter="make">${options([['','Все марки'], ...makes], filter.make)}</select>${icon('down')}</label>
    <label><select aria-label="Максимальная цена" data-filter="limit">${options([['','Бюджет'], ...limits], filter.limit)}</select>${icon('down')}</label>
    <label><select aria-label="Минимальная оценка" data-filter="grade">${options([['','Оценка'], ...grades], filter.grade)}</select>${icon('down')}</label>
    <label><select aria-label="Максимальный пробег" data-filter="mileage">${options([['','Пробег'], ...kms], filter.mileage)}</select>${icon('down')}</label>
  </div>
  <div class="meta">
    <span id="total" role="status"></span>
    <button id="reset" data-action="reset" hidden>Сбросить</button>
    <label class="sort">${icon('sort')}<span id="sort-label"></span><select aria-label="Сортировка" data-filter="sort">${options(sorts,filter.sort)}</select></label>
  </div>
  <p id="ranking" hidden></p>`;
}
function empty(titleText, text, action) {
  return `<div class="empty"><h2>${titleText}</h2><p>${text}</p>${action}</div>`;
}
function refreshList(saved) {
  const list = saved ? savedCars() : cars.filter(c =>
    (!filter.make || c.make === filter.make) && (!filter.limit || c.price <= Number(filter.limit)) &&
    (!filter.grade || gradeScore(c) >= Number(filter.grade)) && (!filter.mileage || distance(c) <= Number(filter.mileage)));
  if (!saved && filter.sort === 'saving') {
    const diff = new Map(list.map(c => [c.id, compare(c)?.diff ?? 0]));
    list.sort((a,b) => diff.get(b.id) - diff.get(a.id));
  } else if (!saved && filter.sort === 'grade') {
    list.sort((a,b) => gradeScore(b) - gradeScore(a) || distance(a) - distance(b));
  } else if (!saved && filter.sort) {
    list.sort((a,b) => (filter.sort === 'asc' ? 1 : -1) * (a.price - b.price));
  }
  const target = $('#results');
  if (list.length) {
    target.innerHTML = `<div class="cars">${list.map(card).join('')}</div>`;
  } else if (!cars.length) {
    target.innerHTML = empty('Пока нет расчётов', 'Можно сразу обсудить с менеджером, какую машину вы ищете.', '<button class="cta" data-go="?screen=request">Перейти к подбору</button>');
  } else if (saved) {
    target.innerHTML = empty('Здесь будут ваши авто', 'Нажмите на сердце в каталоге, чтобы вернуться к расчёту на этом устройстве.', '<button class="cta" data-go="">Открыть каталог</button>');
  } else {
    target.innerHTML = empty('Совпадений нет', 'Попробуйте изменить условия подбора.', '<button class="cta" data-action="reset">Сбросить фильтры</button>');
  }
  if (!saved) {
    for (const el of document.querySelectorAll('[data-filter]')) el.closest('label').classList.toggle('selected', !!el.value);
    $('#reset').hidden = !Object.values(filter).some(Boolean);
    $('#total').textContent = 'Авто · ' + list.length;
    $('#sort-label').textContent = sorts.find(([value]) => value === filter.sort)[1];
    const ranking = $('#ranking');
    ranking.textContent = filter.sort === 'saving'
      ? 'Выгоду считаем от меньшей из двух цен на Дроме. Авто без сравнения идут последними.'
      : filter.sort === 'grade' ? 'Сначала выше аукционная оценка. При равной оценке выше машина с меньшим пробегом.' : '';
    ranking.hidden = !ranking.textContent;
  }
}
function catalog(saved) {
  screenEl.innerHTML = `<div class="intro">
    <h1>${saved ? 'Избранное' : 'Авто из Японии'}</h1>
    <p>Примеры расчётов до Владивостока</p>
  </div>
  ${saved ? '' : filters()}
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
function request(c) {
  const key = c?.id || 0;
  const old = drafts.get(key) || { model: c ? model(c) : '', budget: c ? num(c.price) : filter.limit ? num(filter.limit) : '', city: '', details: '' };
  const origin = c ? `<a class="origin" href="?car=${c.id}" data-go="?car=${c.id}">${pic(c, 0)}<span>Пример из каталога<b>${esc(title(c))}</b></span>${icon('right')}</a>` : '';
  screenEl.innerHTML = `<div class="request">
    ${backBtn}
    <h1>Подбор авто</h1>
    <p>Укажите, что для вас важно. Менеджер обсудит с вами варианты в Telegram.</p>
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
  $('#copy').onclick = () => copyText(draft);
  update();
  if (c) dock.hidden = true;
  else nav('request');
}

// The server authenticates the Telegram session. No account data is cached on this device.
const jobStates = {
  pending: ['В очереди', 'Расчёт ещё не начался.'],
  running: ['Ищем авто', 'Подбираем лот и проверяем стоимость.'],
  delivered: ['Готово', 'Результат пока не загрузился. Обновите кабинет.'],
  no_matches: ['Нет вариантов', 'Не нашли подходящий лот. Можно изменить параметры подбора.'],
  missing_source: ['Нет данных', 'Не удалось получить данные аукциона.'],
  missing_rates: ['Нет курса', 'Для расчёта не хватило данных о курсе валют.'],
  error: ['Не завершён', 'Не удалось завершить расчёт.'],
  cancelled: ['Отменён', 'Поиск остановлен.']
};
const consultationStates = {new:'Передано менеджеру', working:'Менеджер рассматривает', answered:'Получен ответ', closed:'Обращение закрыто'};
const clientBot = 'KhabAutoClientBot';
function referralPanel(ref) {
  const validate = n => Number.isSafeInteger(n) && n >= 0 ? num(n) : '—';
  const dest = /^https:\/\/t\.me\/([a-z0-9_]+)\?start=ref_[a-z0-9_-]{1,60}$/i.exec(ref?.url);
  if (!dest || dest[1].toLowerCase() !== (bot || clientBot).toLowerCase()) {
    return '<p class="account-warning">Ссылка для приглашений пока недоступна.</p>';
  }
  const share = 'https://t.me/share/url?url=' + encodeURIComponent(ref.url) + '&text=' +
    encodeURIComponent('KHAB AUTO · Примеры расчётов авто из Японии до Владивостока');
  return `<section class="invite">
    <h2>${icon('people')}Пригласить друзей</h2>
    <dl class="invite-counts">
      <div><dt>Пришли</dt><dd>${validate(ref.invited)}</dd></div>
      <div><dt>С расчётом</dt><dd>${validate(ref.calculated)}</dd></div>
      <div><dt>Обратились</dt><dd>${validate(ref.consulted)}</dd></div>
    </dl>
    <p class="invite-link" id="invite-link">${esc(ref.url)}</p>
    <div class="invite-actions">
      <button data-account="copy">${icon('copy')}Копировать</button>
      ${link(share, icon('send') + 'Поделиться', 'send-invite')}
    </div>
  </section>`;
}
function historyItem(row, index, open) {
  const [state, info] = Object.prototype.hasOwnProperty.call(jobStates,row.state) ? jobStates[row.state] : ['Уточняется','Обновите статус расчёта.'];
  const canCancel = row.state === 'pending' || row.state === 'running';
  const date = new Date(Number(row.created) * 1000);
  const created = Number(row.created)>0 && Number.isFinite(date.valueOf()) ?
    date.toLocaleString('ru-RU',{timeZone:'Asia/Vladivostok',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '';
  const result = typeof row.body === 'string' && row.body.trim() ? row.body.trim() : info;
  const tone = row.state === 'delivered' ? 'complete' : canCancel ? 'progress' : '';
  const current = row.consult;
  const stage = current && Object.prototype.hasOwnProperty.call(consultationStates,current.stage) ? consultationStates[current.stage] : 'Уточняем статус';
  const managerBlock = current ? `<div class="consultation">
    <strong>${esc(stage)}</strong>
    ${current.reply ? `<p class="reply">${esc(current.reply)}</p>` : ''}
    <button data-account="update">${icon('refresh')}Обновить статус</button>
  </div>` : '';
  const ask = row.can_consult && !current ? `<button class="cta" data-account="consult">Обсудить с менеджером ${icon('request')}</button>` : '';
  const cancellation = canCancel ? '<button class="cancel-job" data-account="cancel">Отменить расчёт</button>' : '';
  return `<details class="job" data-row="${index}" ${open ? 'open' : ''}>
    <summary>
      <span class="job-car"><b>${esc(nameCase(row.model || 'Расчёт авто'))}</b><small>${esc(created)}</small></span>
      <span class="badge ${tone}">${esc(state)}</span>${icon('down')}
      ${current ? `<span class="consult-stage">${esc(stage)}</span>` : ''}
    </summary>
    <div class="job-info">
      <p class="job-result">${esc(result)}</p>
      ${managerBlock}
      <div class="options">${ask}${cancellation}</div>
      <div class="decision" role="group" aria-label="Подтверждение действия" hidden></div>
    </div>
  </details>`;
}
async function copyText(el) {
  if (!el) return;
  try { await navigator.clipboard.writeText(el.textContent); notify('Скопировано'); }
  catch {
    const range = document.createRange();
    range.selectNodeContents(el);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    notify('Текст выделен. Скопируйте его вручную.');
  }
}
function cabinet() {
  nav('cabinet');
  const launch = 'https://t.me/' + clientBot + '?startapp=cabinet';
  if (!tg?.initData) {
    screenEl.innerHTML = `<div class="cabinet">
      <div class="intro"><h1>Кабинет</h1><p>Ваши расчёты, ответы менеджера и приглашения</p></div>
      <section class="entry">
        ${icon('account')}<h2>Откройте кабинет в Telegram</h2>
        <p>Так мы сможем показать ваши заявки и персональную ссылку для друзей.</p>
        ${link(launch,'Открыть в Telegram' + icon('send'),'cta open-cabinet')}
      </section>
    </div>`;
    return;
  }
  screenEl.innerHTML = `<div class="cabinet">
    <div class="cabinet-title"><h1>Кабинет</h1><button data-account="update">${icon('refresh')}Обновить</button></div>
    <p class="account-alert" role="status"></p>
    <div id="account-content"></div>
  </div>`;
  const root = $('.cabinet'), content = $('#account-content'), alert = $('.account-alert');
  let rows = [], busy = false;
  async function sync(op = 'state', item = null) {
    if (busy || (op !== 'state' && !item?.ref)) return;
    const expanded = new Set(Array.from(root.querySelectorAll('.job[open]'), d => rows[d.dataset.row]?.ref));
    busy = true;
    root.setAttribute('aria-busy', 'true');
    root.querySelectorAll('button').forEach(b => { b.disabled = true; });
    alert.textContent = op === 'state' ? 'Обновляем кабинет…' : 'Ждём подтверждения…';
    try {
      const data = await window.khabAccount(op, item ? {ref:item.ref} : {});
      if (!root.isConnected) return;
      if (!Array.isArray(data?.rows)) throw new Error('Unavailable');
      rows = data.rows.slice().sort((a,b) => Number(b.created) - Number(a.created));
      const jobs = rows.length ? rows.map((row,i) => historyItem(row,i,expanded.has(row.ref))).join('') :
        '<div class="no-history"><p>Когда вы закажете расчёт в боте, здесь появятся его статус и результат.</p><button class="cta" data-go="">Выбрать авто</button></div>';
      content.innerHTML = `<section class="history">
        <h2>Мои расчёты <span>${rows.length}</span></h2>
        ${jobs}
        <p class="fine">Время Хабаровска. Здесь видны обращения по расчётам через бота. Личная переписка с менеджером остаётся в Telegram.</p>
      </section>${referralPanel(data.referral)}`;
      alert.textContent = '';
      const final = item && rows.find(r => r.ref === item.ref);
      if (op === 'cancel') notify(final?.state === 'cancelled' ? 'Расчёт отменён' : 'Статус изменился. Проверьте расчёт.');
      if (op === 'consult') notify(final?.consult ? 'Обращение зарегистрировано' : 'Проверьте статус обращения.');
    } catch {
      if (!root.isConnected) return;
      alert.textContent = op === 'state' ? 'Не удалось обновить кабинет. Попробуйте ещё раз или откройте приложение заново в Telegram.' :
        'Действие не подтверждено. Обновите кабинет и проверьте статус перед повтором.';
      if (op !== 'state') content.replaceChildren();
      if (!content.children.length) {
        content.innerHTML = link('https://t.me/' + clientBot + '?start=cabinet', 'Войти через бота' + icon('send'), 'post');
      }
    } finally {
      busy = false;
      root.removeAttribute('aria-busy');
      root.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }
  root.addEventListener('click', event => {
    const btn = event.target.closest('button[data-account]');
    if (!btn || busy) return;
    const op = btn.dataset.account;
    if (op === 'copy') return copyText($('#invite-link',root));
    if (op === 'update') return sync();
    const job = btn.closest('.job'), record = job && rows[job.dataset.row];
    if (!record) return;
    const decision = $('.decision',job), options = $('.options',job);
    if (op === 'keep') {
      decision.hidden = true;
      options.hidden = false;
      $('button',options)?.focus({preventScroll:true});
      return;
    }
    if (op === 'confirm') {
      const action = decision.dataset.op;
      if (action === 'cancel' || action === 'consult') sync(action,record);
      return;
    }
    if (!['cancel','consult'].includes(op)) return;
    const cancel = op === 'cancel';
    decision.dataset.op = op;
    decision.innerHTML = `<p>${cancel ? 'Остановить подбор для этого расчёта?' : 'Передать этот расчёт менеджеру для консультации?'}</p>
      <button data-account="confirm" class="${cancel ? 'cancel-job' : 'cta'}">${cancel ? 'Да, отменить расчёт' : 'Да, передать менеджеру'}</button>
      <button data-account="keep">${cancel ? 'Продолжить подбор' : 'Вернуться'}</button>`;
    options.hidden = true;
    decision.hidden = false;
    $('button[data-account=keep]',decision).focus({preventScroll:true});
    decision.scrollIntoView({block:'nearest'});
  });
  sync();
}

function unavailablePost(id, reason) {
  const guest = reason === 'guest';
  const primary = guest ? link('https://t.me/' + clientBot + '?startapp=car_' + id,
    'Открыть в Telegram' + icon('send'), 'cta open-post') :
    '<button class="cta" data-action="retry-post">Попробовать снова</button>';
  const subtitle = guest ? 'Откройте этот расчёт в приложении KHAB AUTO или посмотрите публикацию в канале.' :
    reason === 'missing' ? 'Возможно, публикация ещё не попала в каталог. Проверьте пост в канале.' :
    'Проверьте подключение и попробуйте ещё раз. Также можно открыть пост в канале.';
  screenEl.innerHTML = empty(guest ? 'Расчёт из канала' : 'Карточка пока недоступна', subtitle, primary +
    (reason === 'error' ? link('https://t.me/' + clientBot + '?start=car_' + id, 'Открыть через бота', 'post') : '') +
    link(channel + '/' + id, 'Пост в канале' + icon('external'), 'post'));
}
async function openPost(id, y) {
  nav('catalog');
  if (!tg?.initData) return unavailablePost(id,'guest');
  screenEl.innerHTML = '<div id="pending-post" class="loading" role="status">Открываем расчёт из канала…</div>';
  const loader = $('#pending-post');
  try {
    if (pendingPost?.id !== id) {
      pendingPost = {id, data:window.khabAccount('card',{id})};
    }
    const {card} = await pendingPost.data;
    if (!loader.isConnected) return;
    if (card === null) return unavailablePost(id,'missing');
    if (card?.id !== id || !isPositive(card.price) || typeof card.make !== 'string' || !card.make.trim() ||
        typeof card.model !== 'string' || !card.model.trim()) throw new Error('Invalid post');
    selectedPost = {...card, photos:Array.isArray(card.photos) ? card.photos.filter(postPhotoOK) : []};
    render(y);
  } catch {
    if (loader.isConnected) unavailablePost(id,'error');
  } finally {
    if (pendingPost?.id === id) pendingPost = null;
  }
}
function render(y = 0) {
  if (!available) return;
  const {page, c, id} = view();
  buttons(page);
  if (tg?.BackButton && tg?.isVersionAtLeast?.('6.1')) page === 'catalog' ? tg.BackButton.hide() : tg.BackButton.show();
  if (page === 'detail') detail(c);
  else if (page === 'request') request(c);
  else if (page === 'cabinet') cabinet();
  else if (page === 'missing') openPost(id,y);
  else catalog(page === 'saved');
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
  else if (el.dataset.action === 'retry-post') render();
  else if (el.dataset.action === 'reset') { Object.keys(filter).forEach(key => { filter[key] = ''; }); render(); }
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
  const car = /^car_([1-9]\d{0,9})$/.exec(start);
  if (car || start === 'request' || start === 'cabinet') history.replaceState({}, '', location.pathname + (car ? '?car=' + car[1] : '?screen=' + start));
}
load();

