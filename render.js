window.PM = window.PM || {};

(() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COLORS = ['#1F2A44', '#C8553D', '#C9A227', '#2E3D5E', '#8C6A9E', '#2F8F5B', '#B5683B'];
  const uz = () => PM.lang === 'uz';
  const LV = () => uz()
    ? { low: 'past', medium: 'o‘rtacha', high: 'yuqori' }
    : { low: 'низкая', medium: 'средняя', high: 'высокая' };

  function md(src) {
    const lines = String(src || '').split('\n');
    let html = '', list = false, table = [];
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    const flushList = () => { if (list) { html += '</ul>'; list = false; } };
    const flushTable = () => {
      if (!table.length) return;
      const rows = table.filter(r => !/^\|\s*-/.test(r)).map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      html += '<table>' + rows.map((r, i) => '<tr>' + r.map(c => i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('') + '</tr>').join('') + '</table>';
      table = [];
    };
    for (const l of lines) {
      if (/^\s*\|/.test(l)) { flushList(); table.push(l.trim()); continue; }
      flushTable();
      const h = l.match(/^(#{1,3})\s+(.*)/);
      if (h) { flushList(); html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; }
      else if (/^\s*[-*]\s+/.test(l)) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`; }
      else if (l.trim()) { flushList(); html += `<p>${inline(l)}</p>`; }
      else flushList();
    }
    flushList(); flushTable();
    return `<div class="md">${html}</div>`;
  }

  function smart(o, mem) {
    const names = { S: 'Specific', M: 'Measurable', A: 'Achievable', R: 'Relevant', T: 'Time-bound' };
    const letters = Object.keys(names).map(k => {
      const c = o.checks?.[k] || {};
      return `<div class="letter ${c.ok ? 'ok' : 'no'}"><span class="l">${k}</span> ${c.ok ? '✓' : '✗'}<small><b>${names[k]}</b><br>${esc(c.note)}</small></div>`;
    }).join('');
    const before = uz() ? 'Oldin' : 'Было';
    return `<div class="letters">${letters}</div>
      <div class="before">${before}: «${esc(mem.brief?.idea)}»</div>
      <div class="goal">${esc(o.goal)}</div>
      <ul class="kpi">${(o.kpis || []).map(k => `<li>${esc(k)}</li>`).join('')}</ul>`;
  }

  const quadrant = s => {
    if (uz()) {
      return s.influence >= 6
        ? (s.interest >= 6 ? 'Yaqindan boshqarish' : 'Qoniqtirib turish')
        : (s.interest >= 6 ? 'Xabardor qilish' : 'Kuzatish');
    }
    return s.influence >= 6
      ? (s.interest >= 6 ? 'Управлять вплотную' : 'Держать удовлетворёнными')
      : (s.interest >= 6 ? 'Информировать' : 'Наблюдать');
  };

  function stakeholders(o) {
    const items = o.items || [];
    const seen = {};
    const dots = items.map((s, i) => {
      const key = s.influence + ':' + s.interest;
      const shift = (seen[key] = (seen[key] || 0) + 1) - 1;
      const x = Math.min(94, Math.max(6, (s.interest - 0.5) * 10 + shift * 4));
      const y = Math.min(92, Math.max(6, (s.influence - 0.5) * 10));
      return `<span class="dot" title="${esc(s.name)}" style="left:${x}%;bottom:${y}%">${i + 1}</span>`;
    }).join('');
    const q = uz()
      ? { tl: 'Qoniqtirib turish', tr: 'Yaqindan boshqarish', bl: 'Kuzatish', br: 'Xabardor qilish', ay: 'Ta’sir →', ax: 'Qiziqish →', who: 'Kim', ii: 'Ta’sir/Qiziq.', st: 'Strategiya' }
      : { tl: 'Держать удовлетворёнными', tr: 'Управлять вплотную', bl: 'Наблюдать', br: 'Информировать', ay: 'Влияние →', ax: 'Интерес →', who: 'Кто', ii: 'Влиян./Интер.', st: 'Стратегия' };
    const rows = items.map((s, i) => `<tr><td><span class="num">${i + 1}</span><b>${esc(s.name)}</b></td><td>${s.influence}/${s.interest}</td><td><span class="tag">${quadrant(s)}</span><br>${esc(s.strategy)}</td></tr>`).join('');
    return `<div class="mx">
      <div class="matrix">
        <div class="q tl">${q.tl}</div><div class="q tr">${q.tr}</div>
        <div class="q bl">${q.bl}</div><div class="q br">${q.br}</div>
        <div class="ax-y">${q.ay}</div><div class="ax-x">${q.ax}</div>${dots}
      </div>
      <table class="t"><tr><th>${q.who}</th><th>${q.ii}</th><th>${q.st}</th></tr>${rows}</table>
    </div>`;
  }

  function gantt(o) {
    const tasks = o.tasks || [];
    const W = Math.max(o.weeks || 0, ...tasks.map(t => t.start + t.duration - 1), 1);
    const owners = [...new Set(tasks.map(t => t.owner))];
    const color = ow => COLORS[owners.indexOf(ow) % COLORS.length];
    const wk = uz() ? 'H' : 'Н';
    const head = `<div></div><div class="g-head" style="grid-template-columns:repeat(${W},1fr)">${Array.from({ length: W }, (_, i) => `<div>${wk}${i + 1}</div>`).join('')}</div>`;
    const grid = `repeating-linear-gradient(90deg, transparent 0 calc(${100 / W}% - 1px), #ebe4d7 calc(${100 / W}% - 1px) ${100 / W}%)`;
    const rows = tasks.map((t, i) => `
      <div class="g-task">${esc(t.name)}</div>
      <div class="g-track" style="background:${grid}">
        <div class="g-bar" title="${esc(t.owner)}" style="left:${(t.start - 1) / W * 100}%;width:${t.duration / W * 100}%;background:${color(t.owner)};animation-delay:${i * 0.07}s">${esc(t.owner)}</div>
      </div>`).join('');

    const load = {};
    tasks.forEach(t => (load[t.owner] = (load[t.owner] || 0) + 1));
    const [top, n] = Object.entries(load).sort((a, b) => b[1] - a[1])[0] || [];
    const overlaps = [];
    for (let w = 1; w <= W; w++) {
      const by = {};
      tasks.filter(t => w >= t.start && w < t.start + t.duration).forEach(t => (by[t.owner] = (by[t.owner] || 0) + 1));
      Object.entries(by).forEach(([ow, c]) => {
        if (c >= 3) overlaps.push(uz() ? `${ow} — hafta ${w}` : `${ow} — нед. ${w}`);
      });
    }
    let check = '';
    if (n && n > tasks.length / 3) {
      check += uz()
        ? `<div class="warnbox">⚠️ <b>«Odam-orkestr»:</b> «${esc(top)}»da ${n} / ${tasks.length} vazifa. Bir qismini topshiring.</div>`
        : `<div class="warnbox">⚠️ <b>«Человек-оркестр»:</b> у «${esc(top)}» ${n} из ${tasks.length} задач. Делегируйте часть полосок.</div>`;
    }
    if (overlaps.length) {
      check += uz()
        ? `<div class="warnbox">🫀 <b>Ustma-ust:</b> bir vaqtda 3+ vazifa — ${esc([...new Set(overlaps)].slice(0, 4).join('; '))}.</div>`
        : `<div class="warnbox">🫀 <b>Наслоения:</b> 3+ задачи одновременно — ${esc([...new Set(overlaps)].slice(0, 4).join('; '))}.</div>`;
    }
    if (!check) {
      check = uz()
        ? `<div class="okbox">✅ Yuklama taqsimlangan: hech kimda uchdan biridan ortiq vazifa va uchlik ustma-ust yo‘q.</div>`
        : `<div class="okbox">✅ Нагрузка распределена: ни у кого нет больше трети задач и тройных наслоений.</div>`;
    }
    return `<div class="gantt">${head}${rows}</div>${check}`;
  }

  function risks(o) {
    const lv = LV();
    const sev = r => (r.probability === 'high' || r.impact === 'high') && r.probability !== 'low' ? 'high' : (r.probability === 'low' && r.impact !== 'high' ? 'low' : '');
    const whatIf = uz() ? 'Agar…' : 'Что, если…';
    const prob = uz() ? 'Ehtimol' : 'Вероятность';
    const imp = uz() ? 'Ta’sir' : 'Влияние';
    const watch = uz() ? 'Kuzatadi' : 'Следит';
    return `<div class="risks">${(o.items || []).map(r => `
      <div class="risk ${sev(r)}"><b>${whatIf} ${esc(r.risk)}</b>
        <span class="lv">${prob}: ${lv[r.probability] || esc(r.probability)} · ${imp}: ${lv[r.impact] || esc(r.impact)} · ${watch}: ${esc(r.owner)}</span>
        <div class="pb">🅱️ ${esc(r.planB)}</div></div>`).join('')}</div>`;
  }

  PM.render = function (agent, output, mem) {
    try {
      if (agent.render === 'smart') return smart(output, mem);
      if (agent.render === 'stakeholders') return stakeholders(output);
      if (agent.render === 'gantt') return gantt(output);
      if (agent.render === 'risks') return risks(output);
      if (output.markdown) return md(output.markdown);
      if (output.items && Array.isArray(output.items)) return md(output.items.map(i => '- ' + (typeof i === 'string' ? i : JSON.stringify(i))).join('\n'));
    } catch (e) { /* fall through to raw JSON */ }
    return `<pre class="code">${esc(JSON.stringify(output, null, 2))}</pre>`;
  };
  PM.md = md;
  PM.esc = esc;
})();
