window.PM = window.PM || {};

(() => {
  const esc = s => (PM.esc || (x => String(x ?? '')))(s);
  const uz = () => PM.lang === 'uz';
  const L = (ru, uzText) => (uz() ? uzText : ru);
  const COLORS = ['#1F4E79', '#C8553D', '#C9A227', '#2E3D5E', '#8C6A9E', '#2F8F5B', '#B5683B'];

  function agentName(a) { return uz() && a.nameUz ? a.nameUz : a.name; }
  function agentTag(a) { return uz() && a.taglineUz ? a.taglineUz : a.tagline; }

  function briefBlock(b) {
    if (!b) return '';
    const rows = [
      [L('Название', 'Nomi'), b.title],
      [L('Идея', 'G‘oya'), b.idea],
      [L('Для кого', 'Kim uchun'), b.audience],
      [L('Сколько человек', 'Necha kishi'), b.count],
      [L('Срок, недель', 'Muddat, hafta'), b.deadlineWeeks || b.weeks],
      [L('Бюджет', 'Byudjet'), b.budget],
      [L('Команда', 'Jamoa'), b.team],
    ].filter(([, v]) => v != null && String(v).trim() !== '');
    return `<section class="rep-sec pdf-block">
      <h2>${L('0. Бриф проекта', '0. Loyiha brifi')}</h2>
      <table class="rep-table">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    </section>`;
  }

  function pending(agents, memory) {
    return agents.map((a, i) => {
      const ok = memory && memory[a.writes] != null;
      return `<li class="${ok ? 'ok' : 'wait'}"><b>${i + 1}.</b> ${a.emoji} ${esc(agentName(a))}
        <span>${ok ? L('готово', 'tayyor') : L('ещё нет', 'hali yo‘q')}</span></li>`;
    }).join('');
  }

  /* ---------- on-screen live report (same visual as agent cards) ---------- */
  PM.buildReportHtml = function (memory, agents) {
    const b = memory?.brief;
    const title = b?.title || L('Проект', 'Loyiha');
    const when = new Date().toLocaleString(uz() ? 'uz-UZ' : 'ru-RU');
    const sections = (agents || []).map((a, i) => {
      const out = memory?.[a.writes];
      if (!out) {
        return `<section class="rep-sec wait">
          <h2>${i + 1}. ${a.emoji} ${esc(agentName(a))}</h2>
          <p class="muted">${L('Этот этап ещё не выполнен.', 'Bu bosqich hali bajarilmagan.')}</p>
        </section>`;
      }
      let body = '';
      try { body = PM.render(a, out, memory); }
      catch (e) { body = `<pre>${esc(JSON.stringify(out, null, 2))}</pre>`; }
      return `<section class="rep-sec">
        <h2>${i + 1}. ${a.emoji} ${esc(agentName(a))}</h2>
        <p class="rep-tag">${esc(agentTag(a))}</p>
        <div class="rep-body">${body}</div>
      </section>`;
    }).join('');
    const allDone = (agents || []).every(a => memory?.[a.writes] != null);
    return `<div class="report-doc-inner">
      <header class="rep-head">
        <div class="rep-brand">${L('Школьный проектный офис', 'Maktab loyiha ofisi')}</div>
        <h1>${esc(title)}</h1>
        <p class="muted">${L('Сводка по этапам проекта', 'Loyiha bosqichlari bo‘yicha xulosa')} · ${esc(when)}</p>
        <p class="rep-status">${allDone
          ? L('Цепочка завершена — можно скачать PDF.', 'Zanjir tugadi — PDFni yuklab olish mumkin.')
          : L('Документ заполняется онлайн по мере работы агентов.', 'Hujjat agentlar ishlashi bilan onlayn to‘ldiriladi.')}</p>
      </header>
      <ol class="rep-progress">${pending(agents || [], memory || {})}</ol>
      ${briefBlock(b)}
      ${sections}
    </div>`;
  };

  PM.renderReport = function (memory, agents) {
    const card = document.getElementById('reportCard');
    const doc = document.getElementById('reportDoc');
    const btn = document.getElementById('downloadPdf');
    if (!card || !doc) return;
    const hasAny = memory && (memory.brief || Object.keys(memory).length);
    if (!hasAny) {
      card.classList.add('hidden');
      doc.innerHTML = '';
      if (btn) btn.disabled = true;
      return;
    }
    card.classList.remove('hidden');
    doc.innerHTML = PM.buildReportHtml(memory, agents);
    const ready = (agents || []).some(a => memory[a.writes] != null);
    if (btn) btn.disabled = !ready;
  };

  /* ---------- print-friendly blocks for PDF ---------- */
  function smartPdf(o, mem) {
    const names = { S: 'Specific', M: 'Measurable', A: 'Achievable', R: 'Relevant', T: 'Time-bound' };
    const rows = Object.keys(names).map(k => {
      const c = o.checks?.[k] || {};
      return `<tr class="${c.ok ? 'ok' : 'no'}"><td><b>${k}</b></td><td>${names[k]}</td><td>${c.ok ? '✓' : '✗'}</td><td>${esc(c.note)}</td></tr>`;
    }).join('');
    return `<table class="pdf-smart"><thead><tr>
        <th></th><th>${L('Критерий', 'Mezon')}</th><th></th><th>${L('Комментарий', 'Izoh')}</th>
      </tr></thead><tbody>${rows}</tbody></table>
      <p class="pdf-before">${L('Было', 'Oldin')}: «${esc(mem.brief?.idea)}»</p>
      <div class="pdf-goal">${esc(o.goal)}</div>
      <ul>${(o.kpis || []).map(k => `<li>${esc(k)}</li>`).join('')}</ul>`;
  }

  function stakeholdersPdf(o) {
    const q = s => s.influence >= 6
      ? (s.interest >= 6 ? L('Управлять вплотную', 'Yaqindan boshqarish') : L('Держать удовлетворёнными', 'Qoniqtirib turish'))
      : (s.interest >= 6 ? L('Информировать', 'Xabardor qilish') : L('Наблюдать', 'Kuzatish'));
    const rows = (o.items || []).map((s, i) =>
      `<tr><td>${i + 1}</td><td><b>${esc(s.name)}</b></td><td>${s.influence}</td><td>${s.interest}</td><td>${esc(q(s))}</td><td>${esc(s.strategy)}</td></tr>`
    ).join('');
    return `<table class="pdf-st"><thead><tr>
      <th>#</th><th>${L('Кто', 'Kim')}</th><th>${L('Влияние', 'Ta’sir')}</th><th>${L('Интерес', 'Qiziqish')}</th>
      <th>${L('Квадрант', 'Kvadrant')}</th><th>${L('Стратегия', 'Strategiya')}</th>
    </tr></thead><tbody>${rows}</tbody></table>`;
  }

  function ganttPdf(o) {
    const tasks = o.tasks || [];
    const W = Math.max(o.weeks || 0, ...tasks.map(t => t.start + t.duration - 1), 1);
    const owners = [...new Set(tasks.map(t => t.owner))];
    const color = ow => COLORS[Math.max(0, owners.indexOf(ow)) % COLORS.length];
    const wk = uz() ? 'H' : 'Н';
    const head = `<tr><th class="nm">${L('Задача', 'Vazifa')}</th><th class="ow">${L('Кто', 'Kim')}</th>${
      Array.from({ length: W }, (_, i) => `<th class="wk">${wk}${i + 1}</th>`).join('')
    }</tr>`;
    const rows = tasks.map(t => {
      const cells = Array.from({ length: W }, (_, i) => {
        const w = i + 1;
        const on = w >= t.start && w < t.start + t.duration;
        return `<td class="wk ${on ? 'on' : ''}" style="${on ? `background:${color(t.owner)}` : ''}"></td>`;
      }).join('');
      return `<tr><td class="nm">${esc(t.name)}</td><td class="ow">${esc(t.owner)}</td>${cells}</tr>`;
    }).join('');
    const legend = owners.map(ow =>
      `<span class="pdf-leg"><i style="background:${color(ow)}"></i>${esc(ow)}</span>`
    ).join('');
    return `<table class="pdf-gantt">${head}${rows}</table><div class="pdf-legend">${legend}</div>`;
  }

  function risksPdf(o) {
    const lv = uz()
      ? { low: 'past', medium: 'o‘rtacha', high: 'yuqori' }
      : { low: 'низкая', medium: 'средняя', high: 'высокая' };
    return (o.items || []).map(r => `<div class="pdf-risk pdf-block">
      <b>${L('Что, если…', 'Agar…')} ${esc(r.risk)}</b>
      <div class="muted">${L('Вероятность', 'Ehtimol')}: ${lv[r.probability] || esc(r.probability)}
        · ${L('Влияние', 'Ta’sir')}: ${lv[r.impact] || esc(r.impact)}
        · ${L('Следит', 'Kuzatadi')}: ${esc(r.owner)}</div>
      <div>${L('План Б', 'B-reja')}: ${esc(r.planB)}</div>
    </div>`).join('');
  }

  function mdBlocks(markdown) {
    const html = PM.md ? PM.md(markdown) : `<pre>${esc(markdown)}</pre>`;
    // split long markdown into heading-sized chunks so pages stay intact
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    const md = wrap.querySelector('.md') || wrap;
    const blocks = [];
    let buf = [];
    const flush = () => {
      if (!buf.length) return;
      blocks.push(`<div class="md pdf-block">${buf.join('')}</div>`);
      buf = [];
    };
    [...md.childNodes].forEach(n => {
      if (n.nodeType === 1 && /^H[1-3]$/.test(n.tagName) && buf.length) flush();
      buf.push(n.outerHTML || esc(n.textContent));
    });
    flush();
    return blocks.length ? blocks : [`<div class="pdf-block">${html}</div>`];
  }

  function sectionBlocks(agent, output, memory, index) {
    const head = `<div class="pdf-block pdf-sec-head">
      <h2>${index}. ${agent.emoji} ${esc(agentName(agent))}</h2>
      <p class="rep-tag">${esc(agentTag(agent))}</p>
    </div>`;
    if (!output) {
      return [head + `<p class="muted pdf-block">${L('Этап не выполнен.', 'Bosqich bajarilmagan.')}</p>`];
    }
    if (agent.render === 'smart') return [head, `<div class="pdf-block">${smartPdf(output, memory)}</div>`];
    if (agent.render === 'stakeholders') return [head, `<div class="pdf-block">${stakeholdersPdf(output)}</div>`];
    if (agent.render === 'gantt') return [head, `<div class="pdf-block">${ganttPdf(output)}</div>`];
    if (agent.render === 'risks') return [head, ...((output.items || []).length ? (output.items || []).map((_, i, arr) => {
      // one risk per block
      const one = { items: [arr[i]] };
      return risksPdf(one);
    }) : [`<p class="pdf-block muted">—</p>`])];
    if (output.markdown) return [head, ...mdBlocks(output.markdown)];
    return [head, `<pre class="pdf-block">${esc(JSON.stringify(output, null, 2))}</pre>`];
  }

  function buildPdfBlocks(memory, agents) {
    const b = memory?.brief;
    const title = b?.title || L('Проект', 'Loyiha');
    const when = new Date().toLocaleString(uz() ? 'uz-UZ' : 'ru-RU');
    const blocks = [
      `<header class="pdf-block rep-head">
        <div class="rep-brand">${L('Школьный проектный офис', 'Maktab loyiha ofisi')}</div>
        <h1>${esc(title)}</h1>
        <p class="muted">${L('Отчёт по этапам проекта', 'Loyiha bosqichlari hisoboti')} · ${esc(when)}</p>
      </header>`,
      briefBlock(b),
    ];
    (agents || []).forEach((a, i) => {
      blocks.push(...sectionBlocks(a, memory?.[a.writes], memory, i + 1));
    });
    const flat = blocks.filter(Boolean);
    const glued = [];
    for (let i = 0; i < flat.length; i++) {
      if (flat[i].includes('pdf-sec-head') && flat[i + 1]) {
        glued.push(`<div class="pdf-block">${flat[i]}${flat[i + 1]}</div>`);
        i++;
      } else glued.push(flat[i]);
    }
    return glued;
  }

  function packPages(blocksHtml) {
    const host = document.createElement('div');
    host.className = 'pdf-stage';
    document.body.appendChild(host);

    const PAGE_H = 1040; // content px before footer
    const pages = [];
    const makePage = () => {
      const page = document.createElement('div');
      page.className = 'pdf-page';
      page.style.height = 'auto';
      page.style.minHeight = '0';
      page.style.overflow = 'visible';
      host.appendChild(page);
      return page;
    };
    let page = makePage();

    blocksHtml.forEach(html => {
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const node = tmp.firstElementChild;
      if (!node) return;
      page.appendChild(node);
      if (page.scrollHeight > PAGE_H && page.children.length > 1) {
        page.removeChild(node);
        page.style.height = '1123px';
        page.style.overflow = 'hidden';
        pages.push(page);
        page = makePage();
        page.appendChild(node);
      }
    });
    page.style.height = '1123px';
    page.style.overflow = 'hidden';
    pages.push(page);
    return { host, pages };
  }

  const PAGE_W = 794;
  const PAGE_H = 1123;

  function h2cOpts() {
    // Capture exactly one A4 sheet. A narrower viewport paints a blank page,
    // and a wider html2canvas window shifts the sheet and cuts the right edge.
    return {
      scale: 2,
      backgroundColor: '#ffffff',
      logging: false,
      useCORS: true,
      width: PAGE_W,
      height: PAGE_H,
      windowWidth: PAGE_W,
      windowHeight: PAGE_H,
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0,
    };
  }

  function canvasHasInk(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return false;
    const ctx = canvas.getContext('2d');
    const step = 12;
    for (let y = 0; y < canvas.height; y += step) {
      for (let x = 0; x < canvas.width; x += step) {
        const d = ctx.getImageData(x, y, 1, 1).data;
        if (d[3] > 8 && (d[0] < 248 || d[1] < 248 || d[2] < 248)) return true;
      }
    }
    return false;
  }

  async function pageCanvas(pageEl) {
    const worker = html2pdf().set({
      margin: 0,
      html2canvas: h2cOpts(),
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    }).from(pageEl);
    await worker.toCanvas();
    const canvas = await worker.get('canvas');
    if (!canvasHasInk(canvas)) throw new Error('empty pdf page');
    return canvas;
  }

  function safeName(s) {
    return String(s || 'project').replace(/[^\wа-яёўғқҳА-ЯЁЎҒҚҲ -]/gi, '').trim() || 'project';
  }

  PM.previewPdfPages = function (memory, agents) {
    return packPages(buildPdfBlocks(memory, agents));
  };

  PM.downloadReportPdf = async function (memory, agents) {
    const btn = document.getElementById('downloadPdf');
    const side = document.getElementById('downloadPdfSide');
    const label = btn ? btn.textContent : '';
    [btn, side].forEach(b => { if (b) { b.disabled = true; b.textContent = L('Готовлю PDF…', 'PDF tayyorlanmoqda…'); } });

    const title = safeName(memory?.brief?.title);
    const filename = `${title} — ${L('отчёт', 'hisobot')}.pdf`;
    let stage = null;

    try {
      if (typeof html2pdf !== 'function') throw new Error('html2pdf missing');
      const { host, pages } = packPages(buildPdfBlocks(memory, agents));
      stage = host;

      // page numbers
      pages.forEach((p, i) => {
        const n = document.createElement('div');
        n.className = 'pdf-foot';
        n.textContent = `${i + 1} / ${pages.length}`;
        p.appendChild(n);
      });

      // Build the PDF from verified page images. html2pdf.toPdf() can append a
      // blank sheet when the 1123px page is a fraction taller than A4.
      const scaffold = document.createElement('div');
      scaffold.style.cssText = `width:${PAGE_W}px;height:400px;background:#ffffff;`;
      document.body.appendChild(scaffold);
      let pdf;
      try {
        const boot = html2pdf().set({
          margin: 0,
          html2canvas: {
            scale: 1, backgroundColor: '#ffffff', logging: false,
            width: PAGE_W, height: 400, windowWidth: PAGE_W, windowHeight: 400,
            scrollX: 0, scrollY: 0,
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: [] },
        }).from(scaffold);
        await boot.toPdf();
        pdf = await boot.get('pdf');
      } finally {
        scaffold.remove();
      }

      for (let i = 0; i < pages.length; i++) {
        pages.forEach((p, idx) => { p.style.display = idx === i ? 'block' : 'none'; });
        const canvas = await pageCanvas(pages[i]);
        const img = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) pdf.addPage();
        pdf.setPage(i + 1);
        pdf.addImage(img, 'JPEG', 0, 0, 210, 297);
      }
      pdf.save(filename);
    } catch (e) {
      // fallback: browser print with page-break CSS
      const w = window.open('', '_blank');
      if (!w) throw e;
      const blocks = buildPdfBlocks(memory, agents).join('');
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(filename)}</title>
        <link rel="stylesheet" href="${document.querySelector('link[rel=stylesheet]')?.href || 'css/style.css'}">
        <style>
          @page { size: A4; margin: 14mm; }
          body { background:#fff; color:#1F2A37; font-family: Inter, Segoe UI, sans-serif; }
          .pdf-block, table, .pdf-risk, tr { break-inside: avoid; page-break-inside: avoid; }
          h2 { break-after: avoid; page-break-after: avoid; }
        </style></head><body>${blocks}</body></html>`);
      w.document.close();
      setTimeout(() => w.print(), 500);
    } finally {
      stage?.remove();
      [btn, side].forEach(b => {
        if (!b) return;
        b.disabled = false;
        b.textContent = label || L('⬇ Скачать PDF', '⬇ PDF yuklab olish');
      });
    }
  };
})();
