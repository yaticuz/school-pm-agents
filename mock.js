window.PM = window.PM || {};

/*
 * Offline "LLM" for demo mode: deterministic rule-based answers built from the brief.
 * It returns exactly the same JSON shapes the real agents are asked for in their
 * system prompts, so the UI and the agent chain behave identically in both modes.
 */
(() => {
  const DOMAINS = [
    {
      id: 'robotics', match: /робот|программ|it|ит-|техник|stem/i,
      result: 'запустить кружок с регулярными занятиями 2 раза в неделю и провести итоговый турнир роботов',
      kpis: ['Посещаемость занятий — не ниже 80%', 'Не менее 6 собранных и запрограммированных роботов', 'Итоговый турнир с участием родителей'],
      stakeholders: [['IT-партнёр / местный вуз', 7, 5, 'Попросить наставников и наборы на время запуска'], ['Поставщик наборов', 5, 3, 'Заказать заранее, зафиксировать сроки доставки']],
      prep: ['Закупить наборы и оборудовать кабинет', 'Составить программу занятий'],
      main: ['Провести первые занятия и набор групп', 'Регулярные занятия кружка'],
      final: 'Итоговый турнир роботов',
      risks: [['Наборы задерживаются на таможне или у поставщика', 'medium', 'high', 'Первые 2 недели — занятия на бесплатных онлайн-симуляторах (Tinkercad, Scratch)']],
    },
    {
      id: 'camp', match: /лагер|выезд|поездк|экскурс|поход/i,
      result: 'организовать выезд с программой профессиональных проб по 5 направлениям',
      kpis: ['Не менее 90% записавшихся поехали', '5 профессиональных проб', 'Каждый участник заполнил карту интересов'],
      stakeholders: [['Перевозчик', 6, 3, 'Договор с резервным автобусом и временем подачи'], ['Медработник', 6, 6, 'Список хронических заболеваний и аптечка до выезда'], ['Принимающий лагерь', 7, 5, 'Согласовать программу и меню письменно']],
      prep: ['Собрать согласия родителей и медсправки', 'Договориться с лагерем и перевозчиком'],
      main: ['Инструктаж по безопасности для детей и сопровождающих', 'Выезд и программа профпроб'],
      final: 'Возвращение и защита карт интересов',
      risks: [['Плохая погода в дни выезда', 'medium', 'medium', 'Подготовить программу в помещении, договориться о переносе даты без штрафа'], ['Автобус не пришёл', 'low', 'high', 'Резервный перевозчик в договоре, телефон диспетчера у старшего']],
    },
    {
      id: 'repair', match: /ремонт|спортзал|строит|столов|кабинет|крыш/i,
      result: 'завершить ремонт, пройти приёмку и открыть зал к началу учебного года',
      kpis: ['Акт приёмки подписан до дедлайна', 'Перерасход бюджета — не более 5%', '0 замечаний пожарной инспекции'],
      stakeholders: [['Подрядчик', 8, 6, 'Еженедельная планёрка на объекте, фотоотчёт'], ['Пожарная инспекция', 8, 3, 'Заранее показать проект, пригласить на приёмку'], ['Управление образования', 7, 4, 'Ежемесячный короткий отчёт о ходе работ']],
      prep: ['Смета и выбор подрядчика', 'Закупка материалов'],
      main: ['Демонтаж и черновые работы', 'Чистовая отделка и покрытие пола'],
      final: 'Приёмка и торжественное открытие зала',
      risks: [['Подрядчик срывает сроки', 'high', 'high', 'Поэтапная оплата и штраф в договоре, контакт второго подрядчика'], ['Материалы дорожают', 'medium', 'medium', 'Закупить ключевые материалы сразу после утверждения сметы']],
    },
    {
      id: 'mentor', match: /настав|адаптац|старш|младш|буддин|тьютор/i,
      result: 'сформировать пары «наставник — младший ученик» и провести не менее 6 встреч в каждой паре',
      kpis: ['Не менее 25 пар', '6 встреч в каждой паре', 'Снижение жалоб на адаптацию по опросу учителей'],
      stakeholders: [['Совет старшеклассников', 6, 8, 'Сделать соавторами программы, а не исполнителями'], ['Психолог', 6, 7, 'Короткое обучение наставников и супервизия раз в 2 недели']],
      prep: ['Отобрать и обучить наставников', 'Сформировать пары'],
      main: ['Знакомство пар и первая встреча', 'Регулярные встречи наставников'],
      final: 'Праздник наставничества и вручение сертификатов',
      risks: [['Наставники теряют интерес после 2–3 встреч', 'high', 'medium', 'Публичное признание, сертификат, баллы в портфолио; запасной список наставников']],
    },
  ];

  const GENERIC = {
    result: 'реализовать проект и показать результат на итоговом мероприятии',
    kpis: ['Все ключевые задачи плана выполнены в срок', 'Не менее 80% участников оценили проект на 4–5 из 5', 'Итоговое мероприятие с участием родителей'],
    stakeholders: [],
    prep: ['Подготовить материалы и закупки', 'Распределить роли в команде'],
    main: ['Запуск и первые мероприятия', 'Основная реализация'],
    final: 'Итоговое мероприятие',
    risks: [],
  };

  const domainOf = b => DOMAINS.find(d => d.match.test(`${b.title} ${b.idea}`)) || GENERIC;
  const teamOf = b => (b.team || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
  const pick = (team, re, fallback) => team.find(t => re.test(t)) || fallback || team[0] || 'Ответственный';
  const weeksOf = b => Math.max(3, Math.min(20, parseInt(b.deadlineWeeks || b.weeks, 10) || 8));

  function smart(b) {
    const idea = b.idea || '';
    const hasNum = /\d/.test(idea);
    const hasTime = /(до|к)\s+\d|недел|месяц|сентябр|мая|года|четверт|семестр/i.test(idea);
    const d = domainOf(b);
    const goal = `За ${weeksOf(b)} нед. ${d.result} для ${b.count || 'N'} ${b.audience || 'участников'}` +
      (b.budget ? ` в рамках бюджета ${b.budget}` : '') + '.';
    return {
      checks: {
        S: idea.length > 50 ? { ok: true, note: 'Понятно, что делаем' } : { ok: false, note: 'Слишком общо: какой именно результат?' },
        M: hasNum ? { ok: true, note: 'Есть число' } : { ok: false, note: 'Нет числа: сколько детей, встреч, работ?' },
        A: b.budget ? { ok: true, note: `Есть ресурсы: ${b.budget}` } : { ok: false, note: 'Не указан бюджет — достижимость под вопросом' },
        R: b.audience ? { ok: true, note: `Важно для ${b.audience}` } : { ok: false, note: 'Для кого это и зачем?' },
        T: hasTime ? { ok: true, note: 'Есть срок' } : { ok: false, note: 'В идее нет даты окончания' },
      },
      goal,
      kpis: d.kpis,
    };
  }

  function stakeholders(b) {
    const d = domainOf(b);
    const base = [
      ['Директор', 9, 7, 'Еженедельный статус на 5 минут, решения по бюджету'],
      ['Ученики (' + (b.audience || 'участники') + ')', 4, 9, 'Вовлечь в выбор формата, собирать обратную связь'],
      ['Родители', 5, 8, 'Сообщение в чате на старте и после каждого этапа'],
      ['Учителя / классные руководители', 5, 6, 'Согласовать время, чтобы не мешать урокам'],
      ['Бухгалтерия', 6, 3, 'Заранее показать смету и график платежей'],
      ['Проверяющие органы', 8, 2, 'Держать документы в порядке, не удивлять'],
    ];
    const items = [...base, ...d.stakeholders].map(([name, influence, interest, strategy]) => ({ name, influence, interest, strategy }));
    return { items };
  }

  function gantt(b, mem) {
    const W = weeksOf(b);
    const d = domainOf(b);
    const team = teamOf(b);
    const boss = pick(team, /директор|завуч/i, 'Директор');
    const money = pick(team, /завхоз|бухгалт/i, boss);
    const care = pick(team, /психолог|классн|медсестр|воспит/i, team[team.length - 1]);
    const lead = pick(team.filter(t => t !== boss), /учител|завуч|психолог|совет/i, team[1] || boss);
    const close = (mem.stakeholders?.items || [])
      .filter(s => s.influence >= 6 && s.interest >= 6 && !/директор/i.test(s.name))
      .map(s => s.name);

    const s = n => Math.max(1, Math.round(n));
    const tasks = [
      { name: 'Согласовать цель и бюджет', owner: boss, start: 1, duration: 1 },
      { name: close.length ? `Встреча с ключевыми: ${close.slice(0, 2).join(', ')}` : 'Встреча с родителями и учителями', owner: boss, start: 1, duration: 1 },
      { name: d.prep[0], owner: money, start: 2, duration: s(W * 0.25) },
      { name: d.prep[1], owner: lead, start: 2, duration: s(W * 0.2) },
      { name: d.main[0], owner: lead, start: s(W * 0.4), duration: s(W * 0.15) },
      { name: d.main[1], owner: care, start: s(W * 0.5), duration: s(W * 0.35) },
      { name: 'Промежуточная проверка: идём по плану?', owner: boss, start: s(W * 0.6), duration: 1 },
      { name: d.final, owner: lead, start: W - 1, duration: 1 },
      { name: 'Обратная связь и отчёт', owner: care, start: W, duration: 1 },
    ].map(t => ({ ...t, duration: Math.min(t.duration, W - t.start + 1) }));
    return { weeks: W, tasks };
  }

  function risks(b, mem) {
    const d = domainOf(b);
    const load = {};
    (mem.gantt?.tasks || []).filter(t => !/директор/i.test(t.owner))
      .forEach(t => (load[t.owner] = (load[t.owner] || 0) + t.duration));
    const keyOwner = Object.entries(load).sort((a, b) => b[1] - a[1])[0]?.[0] || 'ответственный';
    const items = [
      [`Заболел ключевой исполнитель (${keyOwner})`, 'medium', 'high', 'Назначить дублёра на каждую задачу и вести общий чек-лист', 'Директор'],
      ['Спонсор или партнёр отказался в последний момент', 'low', 'high', 'Урезанная версия проекта на школьный бюджет; 2 запасных партнёра', 'Директор'],
      ['Внеплановая проверка в разгар проекта', 'medium', 'medium', 'Папка с документами проекта всегда в актуальном виде', 'Завуч'],
      ['Дети теряют интерес в середине', 'medium', 'medium', 'Промежуточное мини-событие и видимый прогресс (стенд, фото)', 'Классные руководители'],
      ...d.risks.map(r => [...r, 'Ответственный за этап']),
    ];
    return { items: items.map(([risk, probability, impact, planB, owner]) => ({ risk, probability, impact, planB, owner })) };
  }

  function charter(b, mem) {
    const g = mem.smart || smart(b);
    const st = mem.stakeholders?.items || [];
    const tasks = mem.gantt?.tasks || [];
    const rk = mem.risks?.items || [];
    const owners = {};
    tasks.forEach(t => (owners[t.owner] = owners[t.owner] || []).push(t.name));
    const close = st.filter(s => s.influence >= 6 && s.interest >= 6);
    const md = [
      `# ${b.title}`,
      `## Цель (SMART)`, g.goal,
      `## Показатели успеха`, ...g.kpis.map(k => `- ${k}`),
      `## Команда и ответственность`, ...Object.entries(owners).map(([o, ts]) => `- **${o}**: ${ts.join('; ')}`),
      `## Ключевые стейкхолдеры`, ...(close.length ? close : st.slice(0, 3)).map(s => `- **${s.name}** — ${s.strategy}`),
      `## План по неделям`, ...tasks.map(t => `- Нед. ${t.start}${t.duration > 1 ? '–' + (t.start + t.duration - 1) : ''}: ${t.name} (${t.owner})`),
      `## Главные риски и План Б`, ...rk.slice(0, 3).map(r => `- **${r.risk}** → ${r.planB}`),
      `## Первый шаг в понедельник`, `- ${tasks[0]?.owner || 'Руководитель'}: ${tasks[0]?.name || 'собрать команду'} — 30 минут, все ответственные за одним столом.`,
    ].join('\n');
    return { markdown: md };
  }

  const templates = {
    parents_letter(b, mem) {
      const last = mem.gantt?.tasks?.slice(-2, -1)[0];
      return { markdown: `Уважаемые родители! 🌟\n\nМы запускаем проект **«${b.title}»** для ${b.audience || 'наших детей'}.\n\n${mem.smart?.goal || ''}\n\nГлавное событие — **${last ? last.name.toLowerCase() : 'итоговое мероприятие'}** (через ${mem.gantt?.weeks || weeksOf(b)} нед.).\n\nЧем вы можете помочь: поддержать ребёнка, подсказать идеи и, если есть возможность, прийти на итоговое событие. Вопросы — пишите классному руководителю. Спасибо! 🙏` };
    },
    budget(b, mem) {
      const tasks = (mem.gantt?.tasks || []).filter(t => !/согласов|встреч|провер|отч/i.test(t.name));
      const rows = tasks.map(t => `| ${t.name} | материалы, услуги | ? |`).join('\n');
      return { markdown: `| Статья | На что | Сумма |\n|---|---|---|\n${rows}\n| Резерв на риски | 10% бюджета | ? |\n\n**Бюджет по брифу:** ${b.budget || 'не указан'}.\n\nВ демо-режиме суммы не придумываются — в Live-режиме агент предложит цифры.` };
    },
    retro(b, mem) {
      return { markdown: `## Ретро проекта «${b.title}» (30 мин)\n\n**Проверка цели:** ${mem.smart?.goal || ''}\n\n### 1. Что получилось (10 мин)\n- Каким результатом мы гордимся?\n- Какой KPI выполнен лучше всего?\n\n### 2. Что мешало (10 мин)\n- Где план разошёлся с реальностью?\n- Какой риск сработал — и помог ли План Б?\n\n### 3. Что делаем иначе (10 мин)\n- Одно правило, которое возьмём в следующий проект\n- Кого из стейкхолдеров подключим раньше?` };
    },
  };

  PM.mock = {
    run(agent, b, mem) {
      if (agent.id === 'smart') return smart(b);
      if (agent.id === 'stakeholders') return stakeholders(b, mem);
      if (agent.id === 'gantt') return gantt(b, mem);
      if (agent.id === 'risks') return risks(b, mem);
      if (agent.id === 'charter') return charter(b, mem);
      const tpl = templates[agent.templateId || agent.id];
      if (tpl) return tpl(b, mem);
      return {
        markdown: `### Демо-режим\nАгент **${agent.name}** создан и подключён к цепочке. Он получил бы на вход: ${agent.reads.map(k => PM.MEMORY_KEYS[k] || k).join(', ')}.\n\nЧтобы он действительно «подумал» по вашим инструкциям, включите **Live-режим** в настройках и укажите API-ключ. Точный промпт, который уйдёт модели, — в панели «Под капотом».`,
      };
    },
  };
})();
