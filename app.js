(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const { esc } = PM;
  const LS_AGENTS = 'spo-agents-v2';
  const LS_SETTINGS = 'spo-settings-v1';
  const LS_LANG = 'spo-lang-v1';
  const clone = o => JSON.parse(JSON.stringify(o));

  PM.lang = (localStorage.getItem(LS_LANG) || localStorage.getItem('pm-lang')) === 'uz' ? 'uz' : 'ru';
  const t = key => PM.t(key);

  const agentName = a => (PM.lang === 'uz' && a.nameUz) ? a.nameUz : a.name;
  const agentTag = a => (PM.lang === 'uz' && a.taglineUz) ? a.taglineUz : a.tagline;
  const presetLabel = p => (PM.lang === 'uz' && p.labelUz) ? p.labelUz : p.label;
  const presetBrief = p => (PM.lang === 'uz' && p.briefUz) ? p.briefUz : p.brief;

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
  const memoryLabel = k => PM.memLabel(k) || state.agents.find(a => a.writes === k)?.name || k;

  /* ---------------- i18n apply ---------------- */
  function applyStaticI18n() {
    $$('[data-i18n]').forEach(el => {
      const v = t(el.dataset.i18n);
      if (v != null && typeof v === 'string') el.textContent = v;
    });
    $$('[data-i18n-html]').forEach(el => {
      const v = t(el.dataset.i18nHtml);
      if (v != null && typeof v === 'string') el.innerHTML = v;
    });
    $$('[data-i18n-placeholder]').forEach(el => {
      const v = t(el.dataset.i18nPlaceholder);
      if (v != null) el.placeholder = v;
    });
    $$('[data-i18n-title]').forEach(el => {
      const v = t(el.dataset.i18nTitle);
      if (v != null) el.title = v;
    });
    document.documentElement.lang = PM.lang === 'uz' ? 'uz' : 'ru';
    document.title = PM.lang === 'uz'
      ? 'Maktab loyiha ofisi — loyiha boshqaruvi uchun AI-agentlar'
      : 'Школьный проектный офис — AI-агенты для управления проектами';
    $('#langRu')?.classList.toggle('on', PM.lang === 'ru');
    $('#langUz')?.classList.toggle('on', PM.lang === 'uz');
    const logo = $('#homeLogo');
    if (logo) logo.title = t('logoTitle');
  }

  function renderFlow() {
    const flowNodes = t('flow') || [];
    $('#flow').innerHTML = flowNodes.map((n, i) =>
      `${i ? '<span class="arr">→</span>' : ''}<div class="node"><div class="ic">${n[0]}</div><b>${n[1]}</b><small>${n[2]}</small></div>`
    ).join('');
  }

  const smartAgent = PM.defaultAgents[0];
  const PARTS_CODE = [
    `<span class="c">// первая строка system prompt</span>\n<span class="s">"${esc(smartAgent.system.split('\n')[0])}"</span>`,
    esc(smartAgent.system.split('\n').slice(1, 11).join('\n')),
    `<span class="k">reads</span>:  [<span class="s">"brief"</span>, <span class="s">"smart"</span>, <span class="s">"stakeholders"</span>]\n<span class="k">writes</span>: <span class="s">"gantt"</span>\n\n<span class="c">// память после трёх агентов</span>\n{ brief: {...}, smart: {...}, stakeholders: {...} }`,
    esc('{"weeks": 8,\n "tasks": [\n   {"name": "Согласовать цель и бюджет", "owner": "Директор", "start": 1, "duration": 1},\n   {"name": "Закупить наборы", "owner": "Завхоз", "start": 2, "duration": 2}\n ]}'),
    `<span class="k">if</span> (tasksOf(owner) > tasks.length / 3)\n  warn(<span class="s">"Человек-оркестр: делегируйте полоски"</span>)\n<span class="k">if</span> (sameWeek(owner) >= 3)\n  warn(<span class="s">"Наслоение — это ваш инфаркт"</span>)`,
    `<span class="k">for</span> (agent <span class="k">of</span> pipeline) {\n  input  = pick(memory, agent.reads)\n  output = <span class="k">await</span> llm(agent.system, input)\n  memory[agent.writes] = output\n}`,
  ];

  let activePart = 0;
  function partsData() {
    return (t('parts') || []).map((p, i) => ({ ...p, code: PARTS_CODE[i] }));
  }
  function renderPart(i) {
    activePart = i;
    $$('.part').forEach((p, k) => p.classList.toggle('active', k === i));
    const p = partsData()[i];
    if (!p) return;
    const of = String(t('partOf')).replace('{n}', String(i + 1));
    $('#partDetail').innerHTML = `<div class="kicker">${of}</div><h3>${p.t}</h3><p>${p.d}</p><pre class="code">${p.code}</pre>`;
  }
  function renderPartsList() {
    const parts = partsData();
    $('#parts').innerHTML = parts.map((p, i) =>
      `<div class="part"><span class="n">${i + 1}</span><div><b>${p.t}</b><small>${p.s}</small></div></div>`
    ).join('');
    $$('.part').forEach((el, i) => { el.onclick = () => renderPart(i); });
    renderPart(activePart);
  }

  function renderPresetSelect() {
    const cur = $('#preset').value;
    $('#preset').innerHTML = PM.presets.map(p =>
      `<option value="${p.id}">${presetLabel(p)}</option>`
    ).join('') + `<option value="">${t('ownProject')}</option>`;
    if ([...$('#preset').options].some(o => o.value === cur)) $('#preset').value = cur;
  }

  function applyLang(lang) {
    PM.lang = lang === 'uz' ? 'uz' : 'ru';
    localStorage.setItem(LS_LANG, PM.lang);
    localStorage.setItem('pm-lang', PM.lang); // sync with local PM deck
    applyStaticI18n();
    renderFlow();
    renderPartsList();
    renderPresetSelect();
    const pid = $('#preset').value;
    const p = PM.presets.find(x => x.id === pid);
    if (p) fillBrief(presetBrief(p));
    renderPipeline();
    renderSettings();
    if (currentTab === 'builder') renderBuilder();
    renderHood();
    // re-render open output cards with new UI chrome labels
    state.agents.forEach(a => {
      const card = $(`#out-${a.id}`);
      if (!card || !state.traces[a.id]) return;
      const tr = state.traces[a.id];
      if (tr.output) {
        card.innerHTML = outputInner(a, PM.render(a, tr.output, state.memory), tr);
        bindCard(card, a);
      }
    });
    refreshReport();
  }

  $('#langRu').onclick = () => applyLang('ru');
  $('#langUz').onclick = () => applyLang('uz');

  /* ---------------- tabs ---------------- */
  let currentTab = 'learn';
  function goto(tab, opts = {}) {
    if (!['learn', 'office', 'builder', 'settings'].includes(tab)) tab = 'learn';
    currentTab = tab;
    $$('nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.tab').forEach(tEl => tEl.classList.toggle('active', tEl.id === 'tab-' + tab));
    const url = '#' + tab;
    if (opts.replace || location.hash === url) history.replaceState({ tab }, '', url);
    else history.pushState({ tab }, '', url);
    if (tab === 'builder') renderBuilder();
    const back = $('#mobileBack');
    if (back) back.hidden = tab === 'learn';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('nav button').forEach(b => { b.onclick = () => goto(b.dataset.tab); });
  $$('[data-goto]').forEach(b => { b.onclick = () => goto(b.dataset.goto); });
  $('#modeBadge').onclick = () => goto('settings');
  const logo = $('#homeLogo') || $('.logo');
  if (logo) {
    logo.setAttribute('role', 'button');
    logo.tabIndex = 0;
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

  /* ---------------- brief ---------------- */
  const F = { title: '#f-title', idea: '#f-idea', audience: '#f-audience', count: '#f-count', deadlineWeeks: '#f-weeks', budget: '#f-budget', team: '#f-team' };
  function fillBrief(b) { Object.entries(F).forEach(([k, sel]) => { $(sel).value = b[k] ?? ''; }); }
  function readBrief() {
    const b = {};
    Object.entries(F).forEach(([k, sel]) => { b[k] = $(sel).value.trim(); });
    b.count = Number(b.count) || b.count;
    b.weeks = Number(b.deadlineWeeks) || 8;
    return b;
  }
  $('#preset').onchange = e => {
    const p = PM.presets.find(x => x.id === e.target.value);
    fillBrief(p ? presetBrief(p) : { title: '', idea: '', audience: '', count: '', deadlineWeeks: 8, budget: '', team: '' });
    clearResults();
  };

  /* ---------------- pipeline ---------------- */
  const STATUS = { running: '<span class="spinner"></span>', done: '✅', error: '⚠️' };
  function renderPipeline() {
    $('#pipeline').innerHTML = state.agents.map(a => `
      <div class="agent-row ${state.status[a.id] || ''}" data-id="${a.id}">
        <input type="checkbox" ${state.disabled.has(a.id) ? '' : 'checked'} title="${PM.lang === 'uz' ? 'Zanjirga qo‘shish' : 'Включить в цепочку'}">
        <span class="em">${a.emoji}</span>
        <div class="meta"><b>${esc(agentName(a))}</b><small>${esc(agentTag(a))}</small></div>
        <span class="st">${STATUS[state.status[a.id]] || ''}</span>
        <button class="btn ghost sm" title="${PM.lang === 'uz' ? 'Faqat shu agent' : 'Запустить только этого агента'}">▶</button>
      </div>`).join('');
    $$('#pipeline .agent-row').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('input').onchange = e => { e.target.checked ? state.disabled.delete(id) : state.disabled.add(id); };
      row.querySelector('button').onclick = () => runOne(id);
    });
  }

  function refreshReport() {
    PM._lastMemory = state.memory;
    PM._lastAgents = state.agents.filter(a => !state.disabled.has(a.id));
    PM.renderReport?.(state.memory, PM._lastAgents);
    const side = $('#downloadPdfSide');
    const main = $('#downloadPdf');
    const ready = state.agents.some(a => state.memory[a.writes] != null);
    if (side) side.disabled = !ready;
    if (main) main.disabled = !ready;
  }

  function clearResults() {
    state.memory = {}; state.traces = {}; state.status = {};
    $$('#outputs .out').forEach(n => n.remove());
    $('#emptyState').classList.remove('hidden');
    refreshReport();
    renderPipeline(); renderHood();
  }
  $('#clearAll').onclick = clearResults;

  function producerOf(key) { return state.agents.find(a => a.writes === key); }

  async function execute(agent) {
    state.status[agent.id] = 'running'; renderPipeline();
    const reading = PM.lang === 'uz' ? 'o‘qiydi' : 'читает';
    const card = outputCard(agent, `<div class="log">⏳ ${esc(agentName(agent))} ${reading}: ${agent.reads.map(memoryLabel).join(', ')}…</div>`);
    try {
      const tr = await PM.runAgent(agent, state.memory, state.settings);
      state.memory[agent.writes] = tr.output;
      state.traces[agent.id] = tr;
      state.status[agent.id] = 'done';
      card.innerHTML = outputInner(agent, PM.render(agent, tr.output, state.memory), tr);
      refreshReport();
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
    refreshReport();
    try { for (const a of agents) await execute(a); }
    catch (e) { /* error already shown on the card */ }
    finally {
      state.running = false; $('#runAll').disabled = false;
      refreshReport();
      if (state.agents.some(a => state.memory[a.writes] != null)) {
        $('#reportCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  $('#runAll').onclick = () => {
    state.memory = {}; state.traces = {}; state.status = {};
    $$('#outputs .out').forEach(n => n.remove());
    runChain(state.agents.filter(a => !state.disabled.has(a.id)));
  };

  async function onDownloadPdf() {
    try { await PM.downloadReportPdf(state.memory, state.agents.filter(a => !state.disabled.has(a.id))); }
    catch (e) { alert(e.message || e); }
  }
  $('#downloadPdf').onclick = onDownloadPdf;
  $('#downloadPdfSide').onclick = onDownloadPdf;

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
    card.innerHTML = `<div class="out-head"><span class="em">${agent.emoji}</span><h3>${esc(agentName(agent))}</h3></div>${inner}`;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return card;
  }
  function outputInner(agent, body, tr) {
    const demoWord = PM.lang === 'uz' ? 'demo' : 'демо';
    const msWord = PM.lang === 'uz' ? 'ms' : 'мс';
    const hoodBtn = PM.lang === 'uz' ? '🔍 Prompt va JSON' : '🔍 Промпт и JSON';
    const readsW = PM.lang === 'uz' ? 'o‘qiydi' : 'читает';
    const writesW = PM.lang === 'uz' ? 'yozadi' : 'пишет';
    const actions = tr ? `<span class="muted" style="font-size:12px">${tr.ms} ${msWord} · ${state.settings.mode === 'live' ? esc(state.settings.model) : demoWord}</span>
      <button class="btn ghost sm" data-act="hood">${hoodBtn}</button>
      ${tr.output?.markdown ? '<button class="btn ghost sm" data-act="dl">⬇ .md</button>' : ''}` : '';
    return `<div class="out-head"><span class="em">${agent.emoji}</span><h3>${esc(agentName(agent))}</h3>${actions}</div>
      <div class="out-body">${body}</div>
      <div class="log">📥 ${readsW}: ${agent.reads.map(memoryLabel).join(', ')} · 📤 ${writesW}: ${memoryLabel(agent.writes)}</div>`;
  }
  function bindCard(card, agent) {
    card.querySelector('[data-act=hood]')?.addEventListener('click', () => openHood(agent.id));
    card.querySelector('[data-act=dl]')?.addEventListener('click', () => {
      const blob = new Blob([state.memory[agent.writes].markdown], { type: 'text/markdown' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(state.memory.brief?.title || 'project').replace(/[^\wа-яёўғқҳ -]/gi, '')} — ${agentName(agent)}.md`;
      a.click();
    });
  }

  /* ---------------- under the hood ---------------- */
  function renderHood(focusId) {
    const ids = state.agents.map(a => a.id).filter(id => state.traces[id]);
    if (!ids.length) {
      $('#hoodBody').innerHTML = `<p class="muted">${PM.lang === 'uz'
        ? 'Zanjirni ishga tushiring — bu yerda modelga ketadigan xabarlar va xom javoblar chiqadi.'
        : 'Запустите цепочку — здесь появятся точные сообщения, которые получает модель, и её сырые ответы.'}</p>`;
      return;
    }
    const ansLabel = PM.lang === 'uz' ? 'assistant · model javobi' : 'assistant · ответ модели';
    $('#hoodBody').innerHTML = ids.map(id => {
      const a = agentById(id), tr = state.traces[id];
      const msgs = tr.messages.map(m => `<div class="msg"><div class="r">${m.role}</div><pre>${esc(m.content)}</pre></div>`).join('');
      return `<div class="step" id="hood-${id}"><h4>${a.emoji} ${esc(agentName(a))}</h4>${msgs}<div class="msg"><div class="r">${ansLabel}</div><pre>${esc(tr.raw)}</pre></div></div>`;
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
    const builtin = PM.lang === 'uz' ? 'o‘rnatilgan' : 'встроенный';
    const yours = PM.lang === 'uz' ? 'sizning agent' : 'ваш агент';
    const writes = PM.lang === 'uz' ? 'yozadi' : 'пишет';
    $('#agentList').innerHTML = state.agents.map(a => `
      <div class="agent-row ${a.id === state.editing ? 'sel' : ''}" data-id="${a.id}">
        <span class="em">${a.emoji}</span><div class="meta"><b>${esc(agentName(a))}</b><small>${a.builtin ? builtin : yours} · ${writes} «${esc(a.writes)}»</small></div>
      </div>`).join('');
    $$('#agentList .agent-row').forEach(r => { r.onclick = () => { state.editing = r.dataset.id; renderBuilder(); }; });
    $('#templates').innerHTML = PM.agentTemplates.map(tpl =>
      `<button class="btn ghost sm" data-t="${tpl.id}">${tpl.emoji} ${esc(PM.lang === 'uz' && tpl.nameUz ? tpl.nameUz : tpl.name)}</button>`
    ).join('');
    $$('#templates button').forEach(b => { b.onclick = () => addFromTemplate(b.dataset.t); });
    fillEditor(agentById(state.editing));
  }

  function fillEditor(a) {
    $('#edKicker').textContent = a.builtin
      ? (PM.lang === 'uz' ? 'O‘rnatilgan agent — promptni o‘zgartirish mumkin' : 'Встроенный агент — можно менять промпт')
      : (PM.lang === 'uz' ? 'Sizning agentingiz' : 'Ваш агент');
    $('#e-emoji').value = a.emoji;
    $('#e-name').value = (PM.lang === 'uz' && a.nameUz) ? a.nameUz : a.name;
    $('#e-tagline').value = (PM.lang === 'uz' && a.taglineUz) ? a.taglineUz : a.tagline;
    $('#e-system').value = a.system;
    const keys = ['brief', ...state.agents.filter(x => x.id !== a.id).map(x => x.writes)];
    $('#e-reads').innerHTML = [...new Set(keys)].map(k =>
      `<label><input type="checkbox" value="${k}" ${a.reads.includes(k) ? 'checked' : ''}> ${esc(memoryLabel(k))}</label>`
    ).join('');
    $('#resetAgent').classList.toggle('hidden', !a.builtin);
    $('#deleteAgent').classList.toggle('hidden', !!a.builtin);
    $('#preview').innerHTML = '';
  }

  function readEditor(a) {
    a.emoji = $('#e-emoji').value.trim() || '🤖';
    const nm = $('#e-name').value.trim() || (PM.lang === 'uz' ? 'Nomsiz' : 'Без имени');
    const tg = $('#e-tagline').value.trim();
    if (PM.lang === 'uz') { a.nameUz = nm; a.taglineUz = tg; }
    else { a.name = nm; a.tagline = tg; }
    a.system = $('#e-system').value;
    a.reads = $$('#e-reads input:checked').map(i => i.value);
    if (!a.reads.length) a.reads = ['brief'];
  }

  $('#saveAgent').onclick = () => {
    const a = agentById(state.editing); readEditor(a); saveAgents(); renderBuilder(); renderPipeline();
    $('#preview').innerHTML = `<div class="okbox">✅ ${PM.lang === 'uz'
      ? 'Saqlandi. Agent allaqachon «Loyiha ofisi» zanjirida.'
      : 'Сохранено. Агент уже в цепочке на вкладке «Проектный офис».'}</div>`;
  };
  $('#previewAgent').onclick = () => {
    const a = clone(agentById(state.editing)); readEditor(a);
    const mem = Object.keys(state.memory).length ? state.memory : { brief: readBrief() };
    const missing = a.reads.filter(k => !mem[k]);
    const langNote = PM.lang === 'uz'
      ? '\n\nIMPORTANT: Answer in Uzbek (Latin script).'
      : '\n\nIMPORTANT: Answer in Russian.';
    const msgs = [
      { role: 'system', content: a.system + langNote },
      { role: 'user', content: (PM.lang === 'uz' ? 'Kirish ma’lumotlari (JSON):\n' : 'Входные данные (JSON):\n') + JSON.stringify(Object.fromEntries(a.reads.filter(k => mem[k]).map(k => [k, mem[k]])), null, 2) },
    ];
    const missMsg = PM.lang === 'uz'
      ? `Hali ma’lumot yo‘q: ${missing.map(memoryLabel).join(', ')}. To‘liq kirish uchun «Loyiha ofisi»da zanjirni ishga tushiring.`
      : `Пока нет данных: ${missing.map(memoryLabel).join(', ')}. Запустите цепочку в «Проектном офисе», чтобы увидеть полный вход.`;
    $('#preview').innerHTML = (missing.length ? `<div class="warnbox">${missMsg}</div>` : '') +
      msgs.map(m => `<div class="kicker" style="margin:14px 0 6px">${m.role}</div><pre class="code">${esc(m.content)}</pre>`).join('');
  };
  $('#resetAgent').onclick = () => {
    const a = agentById(state.editing), d = PM.defaultAgents.find(x => x.id === a.id);
    Object.assign(a, clone(d)); saveAgents(); renderBuilder(); renderPipeline();
  };
  $('#deleteAgent').onclick = () => {
    const a = agentById(state.editing);
    const q = PM.lang === 'uz' ? `«${agentName(a)}» agentini o‘chirish?` : `Удалить агента «${a.name}»?`;
    if (a.builtin || !confirm(q)) return;
    state.agents = state.agents.filter(x => x.id !== a.id); state.editing = null; saveAgents(); renderBuilder(); renderPipeline();
  };
  function uniqueId(base) { let id = base, i = 2; while (agentById(id) || state.agents.some(a => a.writes === id)) id = base + '_' + i++; return id; }
  $('#newAgent').onclick = () => {
    const id = uniqueId('custom');
    state.agents.push({
      id, emoji: '🤖',
      name: 'Новый агент', nameUz: 'Yangi agent',
      tagline: 'Опишите, что он делает', taglineUz: 'Nima qilishini yozing',
      reads: ['brief'], writes: id, render: 'markdown',
      system: 'Ты — помощник директора школы.\nЗадача: ...\nПравила: пиши кратко, не выдумывай факты.\n\nВерни ТОЛЬКО JSON: {"markdown":"..."}',
    });
    state.editing = id; saveAgents(); renderBuilder(); renderPipeline();
  };
  function addFromTemplate(tid) {
    const tpl = PM.agentTemplates.find(x => x.id === tid);
    const id = uniqueId(tpl.id);
    state.agents.push({ ...clone(tpl), id, writes: id, templateId: tpl.id });
    state.editing = id; saveAgents(); renderBuilder(); renderPipeline();
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    const s = state.settings;
    $$('input[name=mode]').forEach(r => { r.checked = r.value === s.mode; });
    $('#s-base').value = s.baseUrl; $('#s-model').value = s.model; $('#s-key').value = s.apiKey;
    $('#s-temp').value = s.temperature; $('#s-temp-v').textContent = s.temperature;
    const opt = [...$('#s-provider').options].find(o => o.value.startsWith(s.baseUrl + '|'));
    $('#s-provider').value = opt ? opt.value : 'custom';
    $('#liveBox').style.opacity = s.mode === 'live' ? 1 : .55;
    const badge = $('#modeBadge');
    badge.textContent = s.mode === 'live' ? `${t('liveMode')} · ${s.model}` : t('demoMode');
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
  $$('input[name=mode]').forEach(r => { r.onchange = collectSettings; });
  $('#s-provider').onchange = e => {
    if (e.target.value === 'custom') return;
    const [url, model] = e.target.value.split('|'); $('#s-base').value = url; $('#s-model').value = model;
  };
  $('#s-temp').oninput = e => { $('#s-temp-v').textContent = e.target.value; };
  $('#saveSettings').onclick = () => {
    collectSettings();
    $('#testRes').textContent = PM.lang === 'uz' ? 'Saqlandi' : 'Сохранено';
  };
  $('#testConn').onclick = async () => {
    collectSettings();
    $('#testRes').textContent = PM.lang === 'uz' ? 'Tekshiryapman…' : 'Проверяю…';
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

  applyStaticI18n();
  renderFlow();
  renderPartsList();
  renderPresetSelect();
  fillBrief(presetBrief(PM.presets[0]));
  renderSettings();
  renderPipeline();
  renderHood();
  const start = location.hash.slice(1);
  if (['learn', 'office', 'builder', 'settings'].includes(start)) goto(start, { replace: true });
  else history.replaceState({ tab: 'learn' }, '', '#learn');

  const autorun = qs.get('run');
  const preset = PM.presets.find(p => p.id === autorun);
  if (preset) {
    $('#preset').value = preset.id; fillBrief(presetBrief(preset));
    goto('office'); $('#runAll').click();
  }
})();
