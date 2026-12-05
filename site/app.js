'use strict';

// Данные кладёт в data.json скрипт .github/scripts/build_site.py. С ?demo показываются выдуманные цели из demo.json.

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTH_LETTERS = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'];
const DAY = 24 * 60 * 60 * 1000;
const DEMO = new URLSearchParams(location.search).has('demo');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const text = (value) => esc(value).replace(/\n/g, '<br>');
const color = (hex) => (/^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : 'var(--muted)');

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function fmtDate(iso, withYear = false) {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

function pct(goal) {
  if (goal.state === 'completed') return 100;
  const total = goal.steps.length;
  return total ? Math.floor((100 * goal.steps.filter((s) => s.done).length) / total) : 0;
}

function average(goals) {
  return goals.length ? Math.round(goals.reduce((sum, g) => sum + pct(g), 0) / goals.length) : 0;
}

const bar = (value, cls = '') => `<div class="bar ${cls}"><span style="width:${Math.max(0, Math.min(100, value))}%"></span></div>`;

// Квартал из milestone вида «Q2 2027» → 2
const quarterOf = (goal, year) => {
  const m = /^Q([1-4])\s+(\d{4})$/.exec(goal.milestone || '');
  return m && Number(m[2]) === year ? Number(m[1]) : null;
};

const quarterEnd = (q, year) => new Date(year, q * 3, 1);

// ---------- Блоки страницы ----------

function header(data) {
  const add = `https://github.com/${data.repo}/issues/new/choose`;
  return `
    <header class="top">
      <a class="brand" href="./">🥅 Goalkeeper</a>
      <a class="btn" href="${esc(add)}">+ Цель</a>
    </header>
    ${DEMO ? '<p class="demo-banner">Это демо с выдуманными целями — так будет выглядеть сайт, когда цели появятся. <a href="./">Мои настоящие цели →</a></p>' : ''}`;
}

function yearPanel(data, active, today) {
  const { year } = data;
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const timePct = Math.round((100 * (today - start)) / (end - start));
  const daysLeft = Math.ceil((end - today) / DAY);
  const daysToStart = Math.ceil((start - today) / DAY);
  const progress = average(active);

  let timeLabel;
  let pace = '';
  if (today < start) {
    timeLabel = `старт через ${daysToStart} ${plural(daysToStart, 'день', 'дня', 'дней')}`;
    pace = active.length
      ? 'Цели записаны — осталось дождаться января. Или начать уже сейчас.'
      : 'Самое время записать цели, пока год не начался.';
  } else if (today >= end) {
    timeLabel = 'год завершён';
    pace = `Итог года — ${progress}% по всем целям.`;
  } else {
    timeLabel = `прошло ${timePct}% · осталось ${daysLeft} ${plural(daysLeft, 'день', 'дня', 'дней')}`;
    if (active.length) {
      const diff = progress - timePct;
      pace = diff >= 0
        ? `💪 Идёшь с опережением: цели выполнены на ${progress}%, а года прошло ${timePct}%.`
        : diff > -10
          ? `👌 Почти по графику: отставание ${-diff}% — один хороший рывок, и догонишь.`
          : `🐢 Отстаёшь от графика на ${-diff}%. Выбери одну цель и сделай по ней один маленький шаг на этой неделе.`;
    }
  }

  return `
    <div class="panel year">
      <div class="year-row">
        <div class="label"><span><b>Время</b></span><span>${timeLabel}</span></div>
        ${bar(today < start ? 0 : timePct, 'time')}
        <div class="quarter-ticks"><span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span></div>
      </div>
      ${active.length ? `
      <div class="year-row">
        <div class="label"><span><b>Цели</b></span><span>${progress}% в среднем</span></div>
        ${bar(progress)}
      </div>` : ''}
      ${pace ? `<p class="pace">${pace}</p>` : ''}
    </div>`;
}

function statsPanel(open, completed, active) {
  return `
    <div class="stats">
      <div class="panel stat"><b>${open.length}</b><span>в работе</span></div>
      <div class="panel stat"><b>${completed.length}</b><span>${plural(completed.length, 'достигнута', 'достигнуты', 'достигнуто')}</span></div>
      <div class="panel stat"><b>${average(active)}%</b><span>общий прогресс</span></div>
    </div>`;
}

function quartersPanel(data, active, today) {
  const nowQ = today.getFullYear() === data.year ? Math.floor(today.getMonth() / 3) + 1 : null;
  const items = [1, 2, 3, 4].map((q) => {
    const goals = active.filter((g) => quarterOf(g, data.year) === q);
    const done = goals.filter((g) => g.state === 'completed').length;
    const past = today >= quarterEnd(q, data.year);
    const note = !goals.length
      ? 'нет целей'
      : `${done} из ${goals.length} ${plural(goals.length, 'цели', 'целей', 'целей')}${past && done < goals.length ? ' · срок прошёл' : ''}`;
    return `
      <div class="panel quarter ${q === nowQ ? 'now' : ''}">
        <h3>Q${q} <small>${goals.length ? `${average(goals)}%` : ''}</small></h3>
        ${bar(goals.length ? average(goals) : 0)}
        <p>${note}</p>
      </div>`;
  });
  return `<div class="quarters">${items.join('')}</div>`;
}

function filters(goals) {
  const areas = new Map();
  goals.forEach((g) => g.areas.forEach((a) => areas.set(a.name, a.color)));
  if (areas.size < 2) return '';
  const buttons = [...areas].sort(([a], [b]) => a.localeCompare(b, 'ru')).map(([name, hex]) =>
    `<button class="filter" data-area="${esc(name)}" aria-pressed="false"><span class="chip"><i style="background:${color(hex)}"></i></span>${esc(name)}</button>`);
  return `<nav class="filters" aria-label="Сферы"><button class="filter" data-area="" aria-pressed="true">Все</button>${buttons.join('')}</nav>`;
}

const chips = (goal) => goal.areas.map((a) => `<span class="chip"><i style="background:${color(a.color)}"></i>${esc(a.name)}</span>`).join('');
const areasAttr = (goal) => esc(goal.areas.map((a) => a.name).join('|'));

function noteBlock(note) {
  return `<p class="note"><time>${fmtDate(note.date)}</time>${text(note.text)}</p>`;
}

function details(goal, { showSteps }) {
  const parts = [];
  if (goal.why) parts.push(`<div><h4>Зачем</h4><p>${text(goal.why)}</p></div>`);
  if (goal.done_when) parts.push(`<div><h4>Как пойму, что сделал</h4><p>${text(goal.done_when)}</p></div>`);
  if (showSteps && goal.steps.length) {
    parts.push(`<div><h4>Шаги</h4><ul class="steps">${goal.steps.map((s) => `<li class="${s.done ? 'done' : ''}">${esc(s.text)}</li>`).join('')}</ul></div>`);
  }
  if (goal.notes.length > 1) {
    const older = goal.notes.slice(0, -1).reverse();
    parts.push(`<div><h4>Журнал</h4><ul class="journal">${older.map((n) => `<li>${noteBlock(n)}</li>`).join('')}</ul></div>`);
  }
  if (!parts.length) return '';
  return `<details><summary>Подробнее</summary><div class="body">${parts.join('')}</div></details>`;
}

function goalCard(goal, data, today) {
  const p = pct(goal);
  const done = goal.steps.filter((s) => s.done).length;
  const q = quarterOf(goal, data.year);
  const overdue = q && today >= quarterEnd(q, data.year);
  const meta = [
    chips(goal),
    goal.milestone && `<span>${esc(goal.milestone)}</span>`,
    goal.deadline && `<span>до ${esc(goal.deadline)}</span>`,
    overdue && '<span class="tag">срок прошёл</span>',
  ].filter(Boolean).join('');
  const last = goal.notes[goal.notes.length - 1];

  return `
    <article class="card" data-areas="${areasAttr(goal)}">
      <h3><a href="${esc(goal.url)}">${esc(goal.title)}</a></h3>
      ${meta ? `<div class="meta">${meta}</div>` : ''}
      <div class="progress">${bar(p)}<b>${p}%</b></div>
      <p class="progress-sub">${goal.steps.length ? `${done} из ${goal.steps.length} ${plural(goal.steps.length, 'шага', 'шагов', 'шагов')}` : 'Шагов пока нет — добавь чекбоксы в описание цели'}</p>
      ${last ? noteBlock(last) : ''}
      ${details(goal, { showSteps: true })}
    </article>`;
}

function habitCard(goal, data, today) {
  const byMonth = new Map();
  goal.steps.forEach((s) => {
    const i = MONTHS.findIndex((m) => s.text.toLowerCase().startsWith(m));
    if (i >= 0) byMonth.set(i, s.done);
  });
  const current = today.getFullYear() < data.year ? -1 : today.getFullYear() > data.year ? 12 : today.getMonth();
  let held = 0;
  let passed = 0;
  const cells = MONTH_LETTERS.map((letter, i) => {
    let state;
    if (!byMonth.has(i)) state = 'off';
    else if (byMonth.get(i)) state = 'done';
    else if (i < current) state = 'missed';
    else if (i === current) state = 'now';
    else state = 'future';
    if (state === 'done') held += 1;
    if (state === 'done' || state === 'missed') passed += 1;
    return `<span class="month ${state}" title="${MONTHS[i]}">${letter}</span>`;
  });
  const last = goal.notes[goal.notes.length - 1];
  const summary = passed ? `Держал ${held} из ${passed} ${plural(passed, 'месяца', 'месяцев', 'месяцев')}` : 'Месяцы ещё впереди';

  return `
    <article class="card habit" data-areas="${areasAttr(goal)}">
      <h3><a href="${esc(goal.url)}">${esc(goal.title)}</a></h3>
      <div class="meta">${chips(goal)}${goal.rule ? `<span>${esc(goal.rule)}</span>` : ''}</div>
      <div class="months">${cells.join('')}</div>
      <p class="progress-sub" style="margin-top:0">${summary}</p>
      ${last ? noteBlock(last) : ''}
      ${details(goal, { showSteps: false })}
    </article>`;
}

function section(title, count, body, extra = '') {
  return `
    <section data-section>
      <div class="section-head"><h2>${title}</h2><span>${count}</span></div>
      ${body}
      ${extra}
    </section>`;
}

function closedList(goals, cls = '') {
  return `<ul class="list ${cls}">${goals.map((g) => `
    <li data-areas="${areasAttr(g)}">
      <a href="${esc(g.url)}">${esc(g.title)}</a>
      <span>${g.closed_at ? fmtDate(g.closed_at) : ''}</span>
    </li>`).join('')}</ul>`;
}

function emptyState(data) {
  const base = `https://github.com/${data.repo}/issues/new?template=`;
  return `
    <div class="panel empty">
      <h2>Целей пока нет</h2>
      <p>Каждая цель — это issue в GitHub. Создай первую, и через минуту она появится здесь с прогрессом.</p>
      <div class="actions">
        <a class="btn" href="${esc(base)}goal.yml">🎯 Добавить цель</a>
        <a class="btn ghost" href="${esc(base)}habit.yml">🔁 Добавить привычку</a>
      </div>
      <a href="?demo">Посмотреть, как это будет выглядеть →</a>
    </div>`;
}

function render(data) {
  const today = data.today ? new Date(`${data.today}T12:00:00`) : new Date();
  const goals = data.goals;
  const open = goals.filter((g) => g.state === 'open');
  const completed = goals.filter((g) => g.state === 'completed').sort((a, b) => b.closed_at.localeCompare(a.closed_at));
  const dropped = goals.filter((g) => g.state === 'not_planned');
  const active = goals.filter((g) => g.state !== 'not_planned');
  const byQuarter = (a, b) => (quarterOf(a, data.year) ?? 9) - (quarterOf(b, data.year) ?? 9) || pct(b) - pct(a);
  const openGoals = open.filter((g) => g.type === 'goal').sort(byQuarter);
  const habits = open.filter((g) => g.type === 'habit');

  let html = header(data) + `
    <div class="hero">
      <h1>Цели на ${data.year}</h1>
      <p class="lead">Что хочу сделать за этот год — и сколько уже сделал.</p>
    </div>
    ${yearPanel(data, active, today)}`;

  if (!goals.length) {
    html += emptyState(data);
  } else {
    html += statsPanel(open, completed, active) + quartersPanel(data, active, today) + filters(goals);
    if (openGoals.length) html += section('🎯 Цели', openGoals.length, `<div class="grid">${openGoals.map((g) => goalCard(g, data, today)).join('')}</div>`);
    if (habits.length) html += section('🔁 Привычки', habits.length, `<div class="grid">${habits.map((g) => habitCard(g, data, today)).join('')}</div>`);
    if (completed.length) html += section('🏆 Достигнуто', completed.length, closedList(completed));
    if (dropped.length) {
      html += section('🍃 Отпущено', dropped.length, `<details><summary>Цели, которые перестали быть важными — это нормально</summary><div class="body">${closedList(dropped, 'faded')}</div></details>`);
    }
    if (data.reviews.length) {
      const reviews = [...data.reviews].sort((a, b) => b.created_at.localeCompare(a.created_at));
      html += section('📝 Итоги месяцев', reviews.length,
        `<ul class="list">${reviews.map((r) => `<li><a href="${esc(r.url)}">${esc(r.title)}</a><span>${r.state === 'open' ? 'ждёт ответа' : '✓'}</span></li>`).join('')}</ul>`);
    }
  }

  html += `
    <footer>
      <span>${data.generated_at ? `Обновлено ${fmtDate(data.generated_at, true)}, ${new Date(data.generated_at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
      <a href="https://github.com/${esc(data.repo)}">Репозиторий на GitHub</a>
    </footer>`;

  const app = document.getElementById('app');
  app.innerHTML = html;
  setupFilters(app);
}

function setupFilters(app) {
  app.querySelectorAll('.filter').forEach((button) => {
    button.addEventListener('click', () => {
      const area = button.dataset.area;
      app.querySelectorAll('.filter').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      app.querySelectorAll('[data-areas]').forEach((el) => {
        el.hidden = Boolean(area) && !el.dataset.areas.split('|').includes(area);
      });
      app.querySelectorAll('[data-section]').forEach((sec) => {
        const items = sec.querySelectorAll('[data-areas]');
        sec.hidden = items.length > 0 && [...items].every((el) => el.hidden);
      });
    });
  });
}

fetch(DEMO ? 'demo.json' : 'data.json', { cache: 'no-store' })
  .then((res) => {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  })
  .then(render)
  .catch(() => {
    document.getElementById('app').innerHTML = '<p class="error">Не получилось загрузить цели. Попробуй обновить страницу.</p>';
  });
