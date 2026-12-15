(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const { esc } = PM;
  const LS_AGENTS = 'spo-agents-v2';
  const LS_SETTINGS = 'spo-settings-v1';
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------------- state ---------------- */
  const GEMINI_DEFAULTS = {
    mode: 'live',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash',
    apiKey: '',
    temperature: 0.3,
  };
  const state = {
    agents: loadAgents(),
    settings: Object.assign({}, GEMINI_DEFAULTS, JSON.parse(localStorage.getItem(LS_SETTINGS) || '{}')),
    memory: {},
    traces: {},
    status: {},
    disabled: new Set(),
    editing: null,
    running: false,
  };

  function loadAgents() {
    const saved = JSON.parse(localStorage.getItem(LS_AGENTS) || 'null');
    if (!saved) return clone(PM.defaultAgents);
    const ids = saved.map(a => a.id);
    return [...saved, ...clone(PM.defaultAgents).filter(a => !ids.includes(a.id))];
  }
  const saveAgents = () => localStorage.setItem(LS_AGENTS, JSON.stringify(state.agents));
  const agentById = id => state.agents.find(a => a.id === id);
  const memoryLabel = k => PM.MEMORY_KEYS[k] || state.agents.find(a => a.writes === k)?.name || k;

  /* ---------------- tabs ---------------- */
  let currentTab = 'learn';
  function goto(tab, opts = {}) {
    if (!['learn', 'office', 'builder', 'settings'].includes(tab)) tab = 'learn';
    currentTab = tab;
    $$('nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + tab));
    const url = '#' + tab;
    if (opts.replace || location.hash === url) history.replaceState({ tab }, '', url);
    else history.pushState({ tab }, '', url);
    if (tab === 'builder') renderBuilder();
    const back = $('#mobileBack');
    if (back) back.hidden = tab === 'learn';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('nav button').forEach(b => b.onclick = () => goto(b.dataset.tab));
  $$('[data-goto]').forEach(b => b.onclick = () => goto(b.dataset.goto));
  $('#modeBadge').onclick = () => goto('settings');
  const logo = $('.logo');
  if (logo) {
    logo.setAttribute('role', 'button');
    logo.tabIndex = 0;
    logo.title = 'На главную';
    logo.onclick = () => goto('learn');
    logo.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goto('learn'); } };
  }
  const mobileBack = $('#mobileBack');
  if (mobileBack) {
    mobileBack.onclick = () => {
      if (history.state && history.state.tab) history.back();
      else goto('learn', { replace: true });
    };
  }
  addEventListener('popstate', e => {
    const tab = (e.state && e.state.tab) || location.hash.slice(1) || 'learn';
    goto(tab, { replace: true });
  });

  /* ---------------- learn ---------------- */
  const flowNodes = [['📝', 'Бриф', 'идея'], ['🎯', 'SMART', 'цель'], ['👥', 'Стейкхолдеры', 'карта'], ['📅', 'Гант', 'план'], ['💰', 'Бюджет', 'с/с+рынок'], ['⛈️', 'Риски', 'План Б'], ['📄', 'Устав', '1 страница']];
  $('#flow').innerHTML = flowNodes.map((n, i) => `${i ? '<span class="arr">→</span>' : ''}<div class="node"><div class="ic">${n[0]}</div><b>${n[1]}</b><small>${n[2]}</small></div>`).join('');

  const smartAgent = PM.defaultAgents[0];
  const PARTS = [
    {
      t: 'Роль', s: 'Кто этот агент', d: 'Одна фраза, которая задаёт «профессию» модели. Роль сужает поле: коуч целей не будет писать смету, а риск-менеджер — поздравление родителям.',
      code: `<span class="c">// первая строка system prompt</span>\n<span class="s">"${esc(smartAgent.system.split('\n')[0])}"</span>`,
    },
    {
      t: 'Задача и правила', s: 'Что делать и чего не делать', d: 'Конкретные шаги и ограничения. Самое важное правило для школы — «не выдумывай»: если данных нет, агент должен сказать, чего не хватает.',
      code: esc(smartAgent.system.split('\n').slice(1, 11).join('\n')),
    },
    {
      t: 'Контекст (память)', s: 'Что агент видит на входе', d: 'Агенты не общаются напрямую — они читают и пишут в общую память. Каждый видит только то, что ему разрешено в поле reads. Это экономит токены и снижает риск, что модель отвлечётся.',
      code: `<span class="k">reads</span>:  [<span class="s">"brief"</span>, <span class="s">"smart"</span>, <span class="s">"stakeholders"</span>]\n<span class="k">writes</span>: <span class="s">"gantt"</span>\n\n<span class="c">// память после трёх агентов</span>\n{ brief: {...}, smart: {...}, stakeholders: {...} }`,
    },
    {
      t: 'Формат ответа', s: 'Строгий JSON, а не «сочинение»', d: 'Если попросить модель вернуть JSON по схеме, её ответ можно нарисовать (матрица, Гант) и передать следующему агенту. Свободный текст оборачиваем в {"markdown": "..."}.',
      code: esc('{"weeks": 8,\n "tasks": [\n   {"name": "Согласовать цель и бюджет", "owner": "Директор", "start": 1, "duration": 1},\n   {"name": "Закупить наборы", "owner": "Завхоз", "start": 2, "duration": 2}\n ]}'),
    },
    {
      t: 'Проверки кодом', s: 'Доверяй, но проверяй', d: 'Часть контроля лучше делать обычным кодом, а не моделью. Здесь код проверяет план Ганта: нет ли «человека-оркестра» (больше трети задач у одного) и тройных наслоений по неделям.',
      code: `<span class="k">if</span> (tasksOf(owner) > tasks.length / 3)\n  warn(<span class="s">"Человек-оркестр: делегируйте полоски"</span>)\n<span class="k">if</span> (sameWeek(owner) >= 3)\n  warn(<span class="s">"Наслоение — это ваш инфаркт"</span>)`,
    },
    {
      t: 'Оркестрация', s: 'Как агенты работают вместе', d: 'Оркестратор запускает агентов по очереди. Если вы запускаете одного агента, а нужных ему данных ещё нет, он сам сначала вызовет «поставщиков» этих данных.',
      code: `<span class="k">for</span> (agent <span class="k">of</span> pipeline) {\n  input  = pick(memory, agent.reads)\n  output = <span class="k">await</span> llm(agent.system, input)\n  memory[agent.writes] = output\n}`,
    },
  ];
  function renderPart(i) {
    $$('.part').forEach((p, k) => p.classList.toggle('active', k === i));
    const p = PARTS[i];
    $('#partDetail').innerHTML = `<div class="kicker">Часть ${i + 1} из 6</div><h3>${p.t}</h3><p>${p.d}</p><pre class="code">${p.code}</pre>`;
  }
  $('#parts').innerHTML = PARTS.map((p, i) => `<div class="part"><span class="n">${i + 1}</span><div><b>${p.t}</b><small>${p.s}</small></div></div>`).join('');
  $$('.part').forEach((el, i) => el.onclick = () => renderPart(i));
  renderPart(0);

  /* ---------------- brief ---------------- */
  const F = { title: '#f-title', idea: '#f-idea', audience: '#f-audience', count: '#f-count', deadlineWeeks: '#f-weeks', budget: '#f-budget', team: '#f-team' };
  $('#preset').innerHTML = PM.presets.map(p => `<option value="${p.id}">${p.label}</option>`).join('') + '<option value="">✏️ Свой проект</option>';
  function fillBrief(b) { Object.entries(F).forEach(([k, sel]) => $(sel).value = b[k] ?? ''); }
  function readBrief() {
    const b = {};
    Object.entries(F).forEach(([k, sel]) => b[k] = $(sel).value.trim());
    b.count = Number(b.count) || b.count;
    b.weeks = Number(b.deadlineWeeks) || 8;
    return b;
  }
  $('#preset').onchange = e => {
    const p = PM.presets.find(x => x.id === e.target.value);
    fillBrief(p ? p.brief : { title: '', idea: '', audience: '', count: '', deadlineWeeks: 8, budget: '', team: '' });
    clearResults();
  };
  fillBrief(PM.presets[0].brief);

  /* ---------------- pipeline ---------------- */
  const STATUS = { running: '<span class="spinner"></span>', done: '✅', error: '⚠️' };
  function renderPipeline() {
    $('#pipeline').innerHTML = state.agents.map(a => `
      <div class="agent-row ${state.status[a.id] || ''}" data-id="${a.id}">
        <input type="checkbox" ${state.disabled.has(a.id) ? '' : 'checked'} title="Включить в цепочку">
        <span class="em">${a.emoji}</span>
        <div class="meta"><b>${esc(a.name)}</b><small>${esc(a.tagline)}</small></div>
        <span class="st">${STATUS[state.status[a.id]] || ''}</span>
        <button class="btn ghost sm" title="Запустить только этого агента">▶</button>
      </div>`).join('');
    $$('#pipeline .agent-row').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('input').onchange = e => { e.target.checked ? state.disabled.delete(id) : state.disabled.add(id); };
      row.querySelector('button').onclick = () => runOne(id);
    });
  }

  function clearResults() {
    state.memory = {}; state.traces = {}; state.status = {};
    $$('#outputs .out').forEach(n => n.remove());
    $('#emptyState').classList.remove('hidden');
    renderPipeline(); renderHood();
  }
  $('#clearAll').onclick = clearResults;

  function producerOf(key) { return state.agents.find(a => a.writes === key); }

  async function execute(agent) {
    state.status[agent.id] = 'running'; renderPipeline();
    const card = outputCard(agent, `<div class="log">⏳ ${esc(agent.name)} читает: ${agent.reads.map(memoryLabel).join(', ')}…</div>`);
    try {
      const tr = await PM.runAgent(agent, state.memory, state.settings);
      state.memory[agent.writes] = tr.output;
      state.traces[agent.id] = tr;
      state.status[agent.id] = 'done';
      card.innerHTML = outputInner(agent, PM.render(agent, tr.output, state.memory), tr);
    } catch (e) {
      state.status[agent.id] = 'error';
      state.traces[agent.id] = { messages: [], raw: String(e.message || e), output: null };
      card.innerHTML = outputInner(agent, `<div class="warnbox">⚠️ ${esc(e.message || e)}</div>`);
      throw e;
    } finally {
      renderPipeline(); renderHood(); bindCard(card, agent);
    }
  }

  async function runChain(agents) {
    if (state.running) return;
    state.running = true; $('#runAll').disabled = true;
    state.memory.brief = readBrief();
    $('#emptyState').classList.add('hidden');
    try { for (const a of agents) await execute(a); }
    catch (e) { /* error already shown on the card */ }
    finally { state.running = false; $('#runAll').disabled = false; }
  }

  $('#runAll').onclick = () => {
    state.memory = {}; state.traces = {}; state.status = {};
    $$('#outputs .out').forEach(n => n.remove());
    runChain(state.agents.filter(a => !state.disabled.has(a.id)));
  };

  function runOne(id) {
    const plan = [];
    const visit = a => {
      a.reads.forEach(k => {
        if (k === 'brief' || state.memory[k]) return;
        const p = producerOf(k);
        if (p && p.id !== a.id && !plan.includes(p)) visit(p);
      });
      if (!plan.includes(a)) plan.push(a);
    };
    visit(agentById(id));
    runChain(plan);
  }

  /* ---------------- output cards ---------------- */
  function outputCard(agent, inner) {
    let card = $(`#out-${agent.id}`);
    if (!card) {
      card = document.createElement('div');
      card.className = 'card out'; card.id = 'out-' + agent.id;
      $('#outputs').appendChild(card);
    }
    card.innerHTML = `<div class="out-head"><span class="em">${agent.emoji}</span><h3>${esc(agent.name)}</h3></div>${inner}`;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return card;
  }
  function outputInner(agent, body, tr) {
    const actions = tr ? `<span class="muted" style="font-size:12px">${tr.ms} мс · ${state.settings.mode === 'live' ? esc(state.settings.model) : 'демо'}</span>
      <button class="btn ghost sm" data-act="hood">🔍 Промпт и JSON</button>
      ${tr.output?.markdown ? '<button class="btn ghost sm" data-act="dl">⬇ .md</button>' : ''}` : '';
    return `<div class="out-head"><span class="em">${agent.emoji}</span><h3>${esc(agent.name)}</h3>${actions}</div>
      <div class="out-body">${body}</div>
      <div class="log">📥 читает: ${agent.reads.map(memoryLabel).join(', ')} · 📤 пишет: ${memoryLabel(agent.writes)}</div>`;
  }
  function bindCard(card, agent) {
    card.querySelector('[data-act=hood]')?.addEventListener('click', () => openHood(agent.id));
    card.querySelector('[data-act=dl]')?.addEventListener('click', () => {
      const blob = new Blob([state.memory[agent.writes].markdown], { type: 'text/markdown' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(state.memory.brief?.title || 'project').replace(/[^\wа-яё -]/gi, '')} — ${agent.name}.md`;
      a.click();
    });
  }

  /* ---------------- under the hood ---------------- */
  function renderHood(focusId) {
    const ids = state.agents.map(a => a.id).filter(id => state.traces[id]);
    if (!ids.length) { $('#hoodBody').innerHTML = '<p class="muted">Запустите цепочку — здесь появятся точные сообщения, которые получает модель, и её сырые ответы.</p>'; return; }
    $('#hoodBody').innerHTML = ids.map(id => {
      const a = agentById(id), tr = state.traces[id];
      const msgs = tr.messages.map(m => `<div class="msg"><div class="r">${m.role}</div><pre>${esc(m.content)}</pre></div>`).join('');
      return `<div class="step" id="hood-${id}"><h4>${a.emoji} ${esc(a.name)}</h4>${msgs}<div class="msg"><div class="r">assistant · ответ модели</div><pre>${esc(tr.raw)}</pre></div></div>`;
    }).join('');
    if (focusId) $('#hood-' + focusId)?.scrollIntoView({ block: 'start' });
  }
  function openHood(id) { $('#hood').classList.add('open'); renderHood(id); }
  $('#openHood').onclick = () => openHood();
  $('#closeHood').onclick = () => $('#hood').classList.remove('open');
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#hood').classList.remove('open'); });

  /* ---------------- builder ---------------- */
  function renderBuilder() {
    if (!state.editing) state.editing = state.agents[0].id;
    $('#agentList').innerHTML = state.agents.map(a => `
      <div class="agent-row ${a.id === state.editing ? 'sel' : ''}" data-id="${a.id}">
        <span class="em">${a.emoji}</span><div class="meta"><b>${esc(a.name)}</b><small>${a.builtin ? 'встроенный' : 'ваш агент'} · пишет «${esc(a.writes)}»</small></div>
      </div>`).join('');
    $$('#agentList .agent-row').forEach(r => r.onclick = () => { state.editing = r.dataset.id; renderBuilder(); });
    $('#templates').innerHTML = PM.agentTemplates.map(t => `<button class="btn ghost sm" data-t="${t.id}">${t.emoji} ${esc(t.name)}</button>`).join('');
    $$('#templates button').forEach(b => b.onclick = () => addFromTemplate(b.dataset.t));
    fillEditor(agentById(state.editing));
  }

  function fillEditor(a) {
    $('#edKicker').textContent = a.builtin ? 'Встроенный агент — можно менять промпт' : 'Ваш агент';
    $('#e-emoji').value = a.emoji; $('#e-name').value = a.name; $('#e-tagline').value = a.tagline; $('#e-system').value = a.system;
    const keys = ['brief', ...state.agents.filter(x => x.id !== a.id).map(x => x.writes)];
    $('#e-reads').innerHTML = [...new Set(keys)].map(k => `<label><input type="checkbox" value="${k}" ${a.reads.includes(k) ? 'checked' : ''}> ${esc(memoryLabel(k))}</label>`).join('');
    $('#resetAgent').classList.toggle('hidden', !a.builtin);
    $('#deleteAgent').classList.toggle('hidden', !!a.builtin);
    $('#preview').innerHTML = '';
  }

  function readEditor(a) {
    a.emoji = $('#e-emoji').value.trim() || '🤖';
    a.name = $('#e-name').value.trim() || 'Без имени';
    a.tagline = $('#e-tagline').value.trim();
    a.system = $('#e-system').value;
    a.reads = $$('#e-reads input:checked').map(i => i.value);
    if (!a.reads.length) a.reads = ['brief'];
  }

  $('#saveAgent').onclick = () => {
    const a = agentById(state.editing); readEditor(a); saveAgents(); renderBuilder(); renderPipeline();
    $('#preview').innerHTML = '<div class="okbox">✅ Сохранено. Агент уже в цепочке на вкладке «Проектный офис».</div>';
  };
  $('#previewAgent').onclick = () => {
    const a = clone(agentById(state.editing)); readEditor(a);
    const mem = Object.keys(state.memory).length ? state.memory : { brief: readBrief() };
    const missing = a.reads.filter(k => !mem[k]);
    const msgs = [
      { role: 'system', content: a.system },
      { role: 'user', content: 'Входные данные (JSON):\n' + JSON.stringify(Object.fromEntries(a.reads.filter(k => mem[k]).map(k => [k, mem[k]])), null, 2) },
    ];
    $('#preview').innerHTML = (missing.length ? `<div class="warnbox">Пока нет данных: ${missing.map(memoryLabel).join(', ')}. Запустите цепочку в «Проектном офисе», чтобы увидеть полный вход.</div>` : '') +
      msgs.map(m => `<div class="kicker" style="margin:14px 0 6px">${m.role}</div><pre class="code">${esc(m.content)}</pre>`).join('');
  };
  $('#resetAgent').onclick = () => {
    const a = agentById(state.editing), d = PM.defaultAgents.find(x => x.id === a.id);
    Object.assign(a, clone(d)); saveAgents(); renderBuilder(); renderPipeline();
  };
  $('#deleteAgent').onclick = () => {
    const a = agentById(state.editing);
    if (a.builtin || !confirm(`Удалить агента «${a.name}»?`)) return;
    state.agents = state.agents.filter(x => x.id !== a.id); state.editing = null; saveAgents(); renderBuilder(); renderPipeline();
  };
  function uniqueId(base) { let id = base, i = 2; while (agentById(id) || state.agents.some(a => a.writes === id)) id = base + '_' + i++; return id; }
  $('#newAgent').onclick = () => {
    const id = uniqueId('custom');
    state.agents.push({
      id, emoji: '🤖', name: 'Новый агент', tagline: 'Опишите, что он делает', reads: ['brief'], writes: id, render: 'markdown',
      system: 'Ты — помощник директора школы.\nЗадача: ...\nПравила: пиши кратко, не выдумывай факты.\n\nВерни ТОЛЬКО JSON: {"markdown":"..."}',
    });
    state.editing = id; saveAgents(); renderBuilder(); renderPipeline();
  };
  function addFromTemplate(tid) {
    const t = PM.agentTemplates.find(x => x.id === tid);
    const id = uniqueId(t.id);
    state.agents.push({ ...clone(t), id, writes: id, templateId: t.id });
    state.editing = id; saveAgents(); renderBuilder(); renderPipeline();
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    const s = state.settings;
    $$('input[name=mode]').forEach(r => r.checked = r.value === s.mode);
    $('#s-base').value = s.baseUrl; $('#s-model').value = s.model; $('#s-key').value = s.apiKey;
    $('#s-temp').value = s.temperature; $('#s-temp-v').textContent = s.temperature;
    const opt = [...$('#s-provider').options].find(o => o.value.startsWith(s.baseUrl + '|'));
    $('#s-provider').value = opt ? opt.value : 'custom';
    $('#liveBox').style.opacity = s.mode === 'live' ? 1 : .55;
    const badge = $('#modeBadge');
    badge.textContent = s.mode === 'live' ? `Live · ${s.model}` : 'Демо-режим';
    badge.classList.toggle('live', s.mode === 'live');
  }
  function collectSettings() {
    Object.assign(state.settings, {
      mode: $$('input[name=mode]').find(r => r.checked)?.value || 'demo',
      baseUrl: $('#s-base').value.trim(), model: $('#s-model').value.trim(), apiKey: $('#s-key').value.trim(),
      temperature: Number($('#s-temp').value),
    });
    localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
    renderSettings();
  }
  $$('input[name=mode]').forEach(r => r.onchange = collectSettings);
  $('#s-provider').onchange = e => {
    if (e.target.value === 'custom') return;
    const [url, model] = e.target.value.split('|'); $('#s-base').value = url; $('#s-model').value = model;
  };
  $('#s-temp').oninput = e => $('#s-temp-v').textContent = e.target.value;
  $('#saveSettings').onclick = () => { collectSettings(); $('#testRes').textContent = 'Сохранено'; };
  $('#testConn').onclick = async () => {
    collectSettings(); $('#testRes').textContent = 'Проверяю…';
    try { const r = await PM.testConnection(state.settings); $('#testRes').textContent = '✅ ' + (r.hello || 'OK'); }
    catch (e) { $('#testRes').textContent = '⚠️ ' + e.message; }
  };

  /* ---------------- init ---------------- */
  const qs = new URLSearchParams(location.search);
  const keyFromUrl = (qs.get('key') || '').trim();
  if (keyFromUrl) {
    Object.assign(state.settings, {
      mode: 'live',
      baseUrl: GEMINI_DEFAULTS.baseUrl,
      model: GEMINI_DEFAULTS.model,
      apiKey: keyFromUrl,
    });
    localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
    qs.delete('key');
    const clean = location.pathname + (qs.toString() ? '?' + qs.toString() : '') + (location.hash || '#learn');
    history.replaceState({ tab: (location.hash || '#learn').slice(1) || 'learn' }, '', clean);
  }

  renderSettings();
  renderPipeline();
  renderHood();
  const start = location.hash.slice(1);
  if (['learn', 'office', 'builder', 'settings'].includes(start)) goto(start, { replace: true });
  else history.replaceState({ tab: 'learn' }, '', '#learn');

  const autorun = qs.get('run');
  const preset = PM.presets.find(p => p.id === autorun);
  if (preset) {
    $('#preset').value = preset.id; fillBrief(preset.brief);
    goto('office'); $('#runAll').click();
  }
})();
