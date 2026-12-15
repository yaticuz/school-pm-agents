window.PM = window.PM || {};

/*
 * Offline "LLM" for demo mode: deterministic rule-based answers built from the brief.
 * It returns exactly the same JSON shapes the real agents are asked for in their
 * system prompts, so the UI and the agent chain behave identically in both modes.
 */
(() => {
  const DOMAINS = [
    {
      id: 'flowers', match: /декор|цвет|флорист|декоративн/i,
      result: 'запустить 2 канала сбыта и простую финмодель (себестоимость → наценка → касса) для декоративных цветов',
      kpis: ['Не менее 30 оплаченных заказов', 'Таблица себестоимости на 5 SKU', 'Доля повторных заказов ≥ 20%'],
      stakeholders: [['Организаторы свадеб / event', 7, 8, 'Каталог + прайс под 3 пакета'], ['Салоны / корп. клиенты', 6, 5, 'Пробный заказ и фотоотчёт'], ['Бухгалтер / учёт', 5, 4, 'Еженедельная сверка кассы и материалов']],
      prep: ['Посчитать себестоимость 5 изделий', 'Собрать портфолио декоративных цветов'],
      main: ['Пилот продаж в 2 каналах', 'Настроить учёт денег и остатков'],
      final: 'Итог: стабильный канал + финмодель на 1 странице',
      risks: [['Сезонность и «тихие» недели', 'high', 'medium', 'Корп. пакеты и предзаказ на праздники'], ['Путаница в деньгах и материалах', 'medium', 'high', 'Один Google Sheet: заказ → расход → оплата']],
    },
    {
      id: 'dildora', match: /дильдор|полуфабрик|пельмен|замороз|ho.?re.?ca|технолог/i,
      result: 'открыть продажи полуфабрикатов: рекламный контур + 5 точек сбыта + консультация технолога',
      kpis: ['5 точек с регулярным забором', '1 рабочий рекламный канал (TG/IG)', 'Чек-лист технолога по сроку годности и упаковке'],
      stakeholders: [['Технолог', 8, 6, '1 выезд + письменные нормы'], ['Владельцы мини-маркетов', 7, 5, 'Пробная партия и условия возврата'], ['SMM / таргет', 5, 7, 'Контент 3 раза в неделю и оффер']],
      prep: ['Бриф технологу и тест партии', 'Список 15 целевых точек'],
      main: ['Реклама + обход точек', 'Договориться с первыми 5 точками'],
      final: 'Недельный ритм поставок и отчёт по продажам',
      risks: [['Точки берут «на пробу» и не заказывают снова', 'high', 'medium', 'Малый тираж + обратная связь через 7 дней'], ['Нарушение сроков годности', 'medium', 'high', 'Маркировка и холодная цепь по чек-листу технолога']],
    },
    {
      id: 'alisher', match: /алишер|спецодежд|швейн|обувн|поставщик|фурнитур/i,
      result: 'собрать карту поставщиков и сквозной поток «заявка → пошив → отгрузка» для спецодежды',
      kpis: ['Не менее 12 B2B-лидов в воронке', '3 надёжных поставщика тканей/фурнитуры', 'Срок от заказа до отгрузки ≤ 14 дней'],
      stakeholders: [['B2B-заказчики', 8, 7, 'Каталог размеров и сроки в договоре'], ['Поставщики тканей', 7, 4, 'Прайс + запас критичных позиций'], ['Бригада цеха', 6, 8, 'Ежедневный статус по заказам на доске']],
      prep: ['Карта поставщиков и альтернативы', 'Шаблон заявки и договора'],
      main: ['Прозвон / визиты к B2B', 'Пилотные 3 заказа end-to-end'],
      final: 'Регламент потока и план загрузки цеха',
      risks: [['Срыв ткани сорвёт срок клиенту', 'high', 'high', 'Страховой запас + второй поставщик'], ['Заказы «теряются» между людьми', 'medium', 'high', 'Одна таблица статусов, один ответственный за заказ']],
    },
    {
      id: 'umida', match: /умид|пошив|ателье|реклам.*шве|реализац/i,
      result: 'запустить минимальную рекламу и канал приёма заказов для швейного цеха',
      kpis: ['20 новых обращений', 'Конверсия в заказ ≥ 25%', 'Портфолио из 10 работ в одном стиле'],
      stakeholders: [['Частные заказчики', 5, 8, 'Простой прайс и сроки в шапке профиля'], ['Магазины / перекуп', 6, 5, 'Условия опта на 1 странице'], ['SMM', 4, 7, '3 поста + 5 сторис в неделю']],
      prep: ['Снять фото работ и собрать прайс', 'Выбрать 1 канал (Telegram или Instagram)'],
      main: ['Публикации и сбор заявок', 'Закрыть первые 10 заказов с отзывами'],
      final: 'Стабильный еженедельный поток заявок',
      risks: [['Реклама без оффера не конвертит', 'high', 'medium', 'Чёткий оффер: изделие + срок + цена «от»'], ['Перегруз швей без плана', 'medium', 'medium', 'Лимит заказов на неделю на доске']],
    },
    {
      id: 'ai-labels', match: /этикет|label|coca.?cola|бренд.?упаков|ai.?дизайн/i,
      result: 'сделать прототип: по брифу бренда ИИ выдаёт 3 варианта этикетки за один визит',
      kpis: ['5 пилотных брифов прогнаны end-to-end', 'Время от брифа до 3 макетов ≤ 30 мин', '1 клиент готов к тестовому тиражу'],
      stakeholders: [['Пилотный клиент', 7, 8, 'Реальный бриф и критерии «принято»'], ['Юрист / ТМ', 8, 3, 'Чек-лист: не копировать чужие знаки'], ['Дизайнер', 6, 7, 'Доводка AI-черновика до печати']],
      prep: ['Шаблон брифа этикетки', 'Промпты и библиотека стилей'],
      main: ['5 пилотов с правками', 'Правила безопасности по ТМ'],
      final: 'Демо-день: заказ → 3 варианта на экране',
      risks: [['Нарушение чужого бренда (как Coca-Cola)', 'medium', 'high', 'Только «в стиле категории», без логотипов чужих ТМ'], ['AI даёт «красиво», но не под печать', 'high', 'medium', 'Чек-лист размеров, CMYK, вылетов до передачи клиенту']],
    },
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

  const parseBudget = b => {
    const n = parseInt(String(b.budget || '').replace(/[^\d]/g, ''), 10);
    return n > 0 ? n : 20000000;
  };
  const fmt = n => Math.round(n).toLocaleString('ru-RU') + ' сум';
  const pct = (part, total) => Math.round(part / total * 100);

  const UNIT_MARKETS = [
    { match: /декор|цвет|флорист|декоративн/i, unit: '1 композиция / букет', market: 180000, our: 145000, materials: 45000, labor: 35000, pack: 8000, scrap: 7000, niche: 'декор и букеты (базар / Instagram / event)' },
    { match: /дильдор|полуфабрик|пельмен|замороз/i, unit: '1 кг / упаковка полуфабрикатов', market: 45000, our: 38000, materials: 18000, labor: 7000, pack: 3000, scrap: 2000, niche: 'заморозка и HoReCa / мини-маркеты' },
    { match: /алишер|спецодежд|швейн|обувн/i, unit: '1 комплект спецодежды', market: 320000, our: 275000, materials: 140000, labor: 70000, pack: 8000, scrap: 12000, niche: 'B2B спецодежда (опт / пошив под заказ)' },
    { match: /умид|пошив|ателье/i, unit: '1 изделие пошива', market: 250000, our: 210000, materials: 90000, labor: 65000, pack: 5000, scrap: 10000, niche: 'ателье / Instagram-пошив' },
    { match: /этикет|label|ai.?дизайн/i, unit: '1 макет этикетки (пакет из 3 вариантов)', market: 1500000, our: 900000, materials: 50000, labor: 400000, pack: 0, scrap: 50000, niche: 'дизайн упаковки / этикетки для малого бренда' },
  ];
  const unitOf = b => UNIT_MARKETS.find(u => u.match.test(`${b.title} ${b.idea}`)) || {
    unit: '1 единица продукта / заказа', market: 200000, our: 160000, materials: 70000, labor: 40000, pack: 8000, scrap: 7000, niche: 'локальный рынок аналогов',
  };

  function finance(b, mem) {
    const total = parseBudget(b);
    const W = weeksOf(b);
    const months = Math.max(1, Math.round(W / 4));
    const team = teamOf(b);
    const d = domainOf(b);
    const u = unitOf(b);
    const cogs = u.materials + u.labor + u.pack + u.scrap;
    const margin = u.our - cogs;
    const marginPct = Math.round(margin / u.our * 100);
    const marketMarginPct = Math.round((u.market - cogs * 1.05) / u.market * 100);
    const fotShare = 0.38;
    const buyShare = 0.28;
    const opexShare = 0.22;
    const reserveShare = 0.12;
    const fot = total * fotShare;
    const buy = total * buyShare;
    const opex = total * opexShare;
    const reserve = total * reserveShare;
    const perRole = team.length ? fot / team.length : fot;
    const roleRows = (team.length ? team : ['Основатель', 'Исполнитель']).map((role, i) => {
      const pay = i === 0 ? perRole * 1.25 : perRole * 0.9;
      const form = /бухгалт|учёт|smm|маркетолог|менеджер/i.test(role) ? 'фикс за период' : (/шве|мастер|технолог|закрой/i.test(role) ? 'сделка / смена' : 'оклад за период');
      return `| ${role} | Работа по проекту ${W} нед. | ${form} | ${fmt(pay)} |`;
    }).join('\n');
    const buys = [
      ['Ключевые материалы / сырьё', d.prep?.[0] || 'запуск производства', fmt(buy * 0.55)],
      ['Упаковка и расходники', 'отгрузка и хранение', fmt(buy * 0.2)],
      ['Инструмент / мелкое оборудование', d.prep?.[1] || 'ускорение работ', fmt(buy * 0.15)],
      ['Прочее по плану Ганта', (mem.gantt?.tasks || []).slice(0, 2).map(t => t.name).join('; ') || 'задачи плана', fmt(buy * 0.1)],
    ].map(([p, why, sum]) => `| ${p} | ${why} | 1 комплект | ${sum} |`).join('\n');
    const opexRows = [
      ['Реклама / SMM', 'привлечение клиентов', fmt(opex * 0.35)],
      ['Доставка / логистика', 'до клиента или точек', fmt(opex * 0.25)],
      ['Связь, сервисы, комиссии', 'приём заказов и оплат', fmt(opex * 0.15)],
      ['Аренда / коммуналка (доля)', `${months} мес. проекта`, fmt(opex * 0.25)],
    ].map(([a, w, s]) => `| ${a} | ${w} | ${s} |`).join('\n');
    const breakEven = Math.ceil((opex * 0.5) / Math.max(margin, 1));
    const md = [
      `## 1. Себестоимость продукта (${u.unit})`,
      `Допущения: оценка для ниши «${u.niche}»; цифры ориентировочные для демо.`,
      `| Статья калькуляции | Сумма | Комментарий |`,
      `|---|---|---|`,
      `| Сырьё / материалы | ${fmt(u.materials)} | Закуп под 1 ед. |`,
      `| Прямая работа | ${fmt(u.labor)} | Время мастера × ставка |`,
      `| Упаковка | ${fmt(u.pack)} | Короб / пакет / этикетка |`,
      `| Брак / потери (доля) | ${fmt(u.scrap)} | ~${Math.round(u.scrap / cogs * 100)}% от полной с/с |`,
      `| **Итого себестоимость 1 шт.** | **${fmt(cogs)}** | |`,
      ``,
      `## 2. Рынок и цена`,
      `Сравниваем с типичными предложениями в нише **${u.niche}** (базар / соцсети / опт — оценка).`,
      `| | На рынке (ориентир) | Наша цель |`,
      `|---|---|---|`,
      `| Цена продажи (${u.unit}) | **${fmt(u.market)}** | **${fmt(u.our)}** |`,
      `| Себестоимость | ≈ ${fmt(Math.round(cogs * 1.05))} у «средних» | **${fmt(cogs)}** |`,
      `| Валовая маржа | ~${marketMarginPct}% | **${marginPct}%** (${fmt(margin)} с 1 шт.) |`,
      ``,
      `- Наша цена **${u.our < u.market ? 'ниже' : u.our > u.market ? 'выше' : 'на уровне'} рынка** на ~**${fmt(Math.abs(u.market - u.our))}** — ${u.our < u.market ? 'вход через цену + качество фото/отзывов' : 'держаемся за сервис, срок и кастом'}.`,
      `- Безопасный коридор цены: **${fmt(Math.round(cogs * 1.35))} – ${fmt(Math.round(u.market * 1.05))}**.`,
      `- Сценарий: чтобы закрыть половину opex только маржой, нужно ≈ **${breakEven}** продаж за период (оценка).`,
      ``,
      `## 3. Сводный бюджет проекта`,
      `Бюджет периода ≈ **${fmt(total)}** (${b.budget ? 'из брифа' : 'оценка'}), горизонт **${W} нед.**`,
      `| Статья | Сумма | Доля % |`,
      `|---|---|---|`,
      `| ФОТ / выплаты команде | ${fmt(fot)} | ${pct(fot, total)}% |`,
      `| Закупки | ${fmt(buy)} | ${pct(buy, total)}% |`,
      `| Операционные расходы | ${fmt(opex)} | ${pct(opex, total)}% |`,
      `| Резерв | ${fmt(reserve)} | ${pct(reserve, total)}% |`,
      `| **Итого** | **${fmt(total)}** | **100%** |`,
      ``,
      `## 4. ФОТ / выплаты команде`,
      `| Роль | Что делает | Форма оплаты | Сумма за период |`,
      `|---|---|---|---|`,
      roleRows,
      ``,
      `## 5. Операционные расходы и закупки`,
      `| Статья | Зачем | Сумма |`,
      `|---|---|---|`,
      opexRows,
      ``,
      `| Позиция | Для чего | Кол-во | Сумма |`,
      `|---|---|---|---|`,
      buys,
      ``,
      `## 6. Резерв и контроль`,
      `- Резерв **${fmt(reserve)}** (~${pct(reserve, total)}%) — срыв поставки / срочный найм / доработка рекламы.`,
      `- Касса: раз в неделю «приход / расход / остаток».`,
      `- Лимит без согласования основателя: до 3% бюджета на одну трату.`,
      `- Любая закупка > 10% бюджета — только после сверки с планом и себестоимостью 1 шт.`,
    ].join('\n');
    return { markdown: md };
  }

  function charter(b, mem) {
    const g = mem.smart || smart(b);
    const st = mem.stakeholders?.items || [];
    const tasks = mem.gantt?.tasks || [];
    const rk = mem.risks?.items || [];
    const owners = {};
    tasks.forEach(t => (owners[t.owner] = owners[t.owner] || []).push(t.name));
    const close = st.filter(s => s.influence >= 6 && s.interest >= 6);
    const finNote = mem.finance?.markdown
      ? (mem.finance.markdown.match(/Итого\*?\*?\s*\|\s*\*?\*?([^\|\n]+)/i) || [])[1] || b.budget || 'см. блок бюджета'
      : (b.budget || 'бюджет не указан');
    const md = [
      `# ${b.title}`,
      `## Цель (SMART)`, g.goal,
      `## Показатели успеха`, ...g.kpis.map(k => `- ${k}`),
      `## Команда и ответственность`, ...Object.entries(owners).map(([o, ts]) => `- **${o}**: ${ts.join('; ')}`),
      `## Бюджет (кратко)`, `- Ориентир: ${String(finNote).trim()}`, `- Детали: блок «Финансовый аналитик» (ФОТ, закупки, резерв)`,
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
    retro(b, mem) {
      return { markdown: `## Ретро проекта «${b.title}» (30 мин)\n\n**Проверка цели:** ${mem.smart?.goal || ''}\n\n### 1. Что получилось (10 мин)\n- Каким результатом мы гордимся?\n- Какой KPI выполнен лучше всего?\n\n### 2. Что мешало (10 мин)\n- Где план разошёлся с реальностью?\n- Какой риск сработал — и помог ли План Б?\n\n### 3. Что делаем иначе (10 мин)\n- Одно правило, которое возьмём в следующий проект\n- Кого из стейкхолдеров подключим раньше?` };
    },
  };

  PM.mock = {
    run(agent, b, mem) {
      if (agent.id === 'smart') return smart(b);
      if (agent.id === 'stakeholders') return stakeholders(b, mem);
      if (agent.id === 'gantt') return gantt(b, mem);
      if (agent.id === 'finance') return finance(b, mem);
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
