window.PM = window.PM || {};

/*
 * An agent = role + instructions (system prompt) + what it reads from shared memory
 * + where it writes its result + how the UI renders that result.
 * Agents talk to each other only through shared memory: each one reads the keys
 * listed in `reads` and writes a JSON object under `writes`.
 */

PM.MEMORY_KEYS = {
  brief: 'Бриф проекта',
  smart: 'SMART-цель',
  stakeholders: 'Карта стейкхолдеров',
  gantt: 'План (Гант)',
  finance: 'Бюджет и ФОТ',
  risks: 'Риски и План Б',
  charter: 'Устав проекта',
};
PM.MEMORY_KEYS_UZ = {
  brief: 'Loyiha brifi',
  smart: 'SMART-maqsad',
  stakeholders: 'Stakeholder xaritasi',
  gantt: 'Reja (Gantt)',
  finance: 'Byudjet va FOT',
  risks: 'Risklar va B-reja',
  charter: 'Loyiha nizomi',
};
PM.memLabel = k => ((PM.lang === 'uz' ? PM.MEMORY_KEYS_UZ : PM.MEMORY_KEYS)[k]) || k;

PM.defaultAgents = [
  {
    id: 'smart',
    emoji: '🎯',
    name: 'Коуч целей',
    nameUz: 'Maqsad kouichi',
    tagline: 'Превращает идею в SMART-цель',
    taglineUz: 'G‘oyani SMART-maqsadga aylantiradi',
    reads: ['brief'],
    writes: 'smart',
    render: 'smart',
    builtin: true,
    system: `Ты — коуч по постановке целей для школьных проектов.
Тебе дают бриф проекта (JSON). Твоя задача:
1. Проверить исходную идею по каждому критерию SMART (Specific, Measurable, Achievable, Relevant, Time-bound).
2. Переписать её в одну SMART-цель: конкретный результат, число, аудитория, дата.
3. Предложить 2–4 измеримых показателя успеха (KPI).

Правила:
- Пиши по-русски, коротко и по делу, без канцелярита.
- Не выдумывай бюджет и даты, которых нет в брифе: если данных не хватает, отметь критерий как ok=false и напиши, чего не хватает.

Верни ТОЛЬКО JSON:
{"checks":{"S":{"ok":true,"note":"..."},"M":{"ok":false,"note":"..."},"A":{...},"R":{...},"T":{...}},
 "goal":"...", "kpis":["...","..."]}`,
  },
  {
    id: 'stakeholders',
    emoji: '👥',
    name: 'Картограф стейкхолдеров',
    nameUz: 'Stakeholder xaritalovchi',
    tagline: 'Кто поможет, а кто может помешать',
    taglineUz: 'Kim yordam beradi, kim to‘sqinlik qilishi mumkin',
    reads: ['brief', 'smart'],
    writes: 'stakeholders',
    render: 'stakeholders',
    builtin: true,
    system: `Ты — аналитик стейкхолдеров школьного проекта.
По брифу и SMART-цели составь список из 6–9 заинтересованных сторон (ученики, родители, учителя, администрация, проверяющие органы, партнёры и т.д. — только те, кто реально связан с проектом).
Для каждой оцени влияние (influence) и интерес (interest) по шкале 1–10 и предложи стратегию работы одной фразой.

Квадранты: влияние ≥6 и интерес ≥6 — «Управлять вплотную»; влияние ≥6, интерес <6 — «Держать удовлетворёнными»; влияние <6, интерес ≥6 — «Информировать»; остальные — «Наблюдать».

Верни ТОЛЬКО JSON:
{"items":[{"name":"...","influence":8,"interest":9,"strategy":"..."}]}`,
  },
  {
    id: 'gantt',
    emoji: '📅',
    name: 'Планировщик',
    nameUz: 'Rejalashtiruvchi',
    tagline: 'Разбивает проект на этапы с ответственными',
    taglineUz: 'Loyihani bosqichlarga va mas’ullarga bo‘ladi',
    reads: ['brief', 'smart', 'stakeholders'],
    writes: 'gantt',
    render: 'gantt',
    builtin: true,
    system: `Ты — планировщик проектов в школе. Составь план работ для диаграммы Ганта.
- 6–10 задач от согласования до обратной связи.
- У каждой задачи: name, owner (кто отвечает — из команды в брифе), start (номер недели, с 1), duration (в неделях).
- Общая длительность не должна превышать количество недель до дедлайна (поле weeks в брифе).
- Распределяй ответственность: у одного человека не больше трети задач. Директор — не «человек-оркестр».
- Учитывай стейкхолдеров: если есть «Управлять вплотную», добавь встречу с ними в начале.

Верни ТОЛЬКО JSON:
{"weeks":8,"tasks":[{"name":"...","owner":"...","start":1,"duration":2}]}`,
  },
  {
    id: 'finance',
    emoji: '💰',
    name: 'Финансовый аналитик',
    nameUz: 'Moliyaviy tahlilchi',
    tagline: 'Себестоимость, рынок, ФОТ и бюджет',
    taglineUz: 'Tannarx, bozor, FOT va byudjet',
    reads: ['brief', 'smart', 'gantt'],
    writes: 'finance',
    render: 'markdown',
    builtin: true,
    system: `Ты — финансовый аналитик малого бизнеса / проекта в Узбекистане. По брифу, SMART-цели и плану Ганта собери понятный разбор денег.

Сделай разделы в Markdown строго в таком порядке:

## 1. Себестоимость продукта (1 единица)
Таблица: статья калькуляции | сумма (сум) | комментарий
Разложи: сырьё/материалы, прямая работа (минуты × ставка), упаковка, доля доставки/брака.
В конце строка **Итого себестоимость 1 шт.**
Если продукт «услуга» — калькуляция на 1 заказ.

## 2. Рынок и цена
Короткий анализ (5–8 строк + таблица):
| | На рынке (ориентир) | Наша цель |
|---|---|---|
| Цена продажи 1 шт./заказа | … сум | … сум |
| Себестоимость | — / оценка рынка | … сум |
| Валовая маржа | типичная для ниши | … % и сум |

Объясни: с кем сравниваем (базар / Instagram / опт / B2B), почему наша цена может быть ниже/на уровне/выше рынка, и какой «коридор» цены безопасен.
Помечай цифры как **оценка**, если в брифе нет прайса.

## 3. Сводный бюджет проекта
Таблица: статья | сумма (сум) | доля %
Итого ≤ бюджет брифа (если указан). Иначе — оценка с пометкой.

## 4. ФОТ / выплаты команде
Таблица: роль | что делает | форма оплаты | сумма за период
Только роли из team в брифе.

## 5. Операционные расходы и закупки
Две таблицы: расходы (статья | зачем | сумма) и закупки (позиция | для чего | кол-во | сумма).

## 6. Резерв и контроль
Резерв 8–12% + 3 правила кассы/лимитов.

Правила:
- По-русски, сум, округление до тысяч.
- В начале — 1 строка «Допущения: …».
- Не придумывай выручку как факт — только сценарий «если продадим N».
- Не копируй чужие бренды как «наш» прайс; для примера рынка можно сказать «аналоги в нише».

Верни ТОЛЬКО JSON: {"markdown":"..."}`,
  },
  {
    id: 'risks',
    emoji: '⛈️',
    name: 'Риск-менеджер',
    nameUz: 'Risk-menejer',
    tagline: 'Играет в «А что, если…» и готовит План Б',
    taglineUz: '«Agar…» o‘yinini o‘ynaydi va B-rejani tayyorlaydi',
    reads: ['brief', 'gantt', 'stakeholders', 'finance'],
    writes: 'risks',
    render: 'risks',
    builtin: true,
    system: `Ты — риск-менеджер. Сыграй в игру «А что, если…» для этого проекта.
Найди 4–6 реалистичных рисков, опираясь на план, стейкхолдеров и бюджет (срыв поставки, кассовый разрыв, ключевой человек выпал, реклама не конвертит и т.п.).
Для каждого: risk (что может случиться), probability и impact (low|medium|high), planB (что делаем, если случилось), owner (кто следит).

Верни ТОЛЬКО JSON:
{"items":[{"risk":"...","probability":"medium","impact":"high","planB":"...","owner":"..."}]}`,
  },
  {
    id: 'charter',
    emoji: '📄',
    name: 'Секретарь проекта',
    nameUz: 'Loyiha kotibi',
    tagline: 'Собирает всё в устав на одну страницу',
    taglineUz: 'Hammasini bir sahifalik nizomga yig‘adi',
    reads: ['brief', 'smart', 'stakeholders', 'gantt', 'finance', 'risks'],
    writes: 'charter',
    render: 'markdown',
    builtin: true,
    system: `Ты — секретарь проектного офиса. Собери из всех материалов устав проекта на одну страницу в Markdown:
# Название
## Цель (SMART)
## Показатели успеха
## Команда и ответственность
## Бюджет (кратко: итог, ФОТ, закупки, резерв)
## Ключевые стейкхолдеры и как с ними работаем
## План по неделям (кратко)
## Главные риски и План Б
## Первый шаг в понедельник

Пиши кратко, по-деловому, по-русски. Не добавляй фактов, которых нет во входных данных.

Верни ТОЛЬКО JSON: {"markdown":"..."}`,
  },
];

/* Ready-made templates for the agent builder. */
PM.agentTemplates = [
  {
    id: 'parents_letter',
    emoji: '✉️',
    name: 'Письмо родителям',
    nameUz: 'Ota-onalarga xat',
    tagline: 'Объявление о проекте для родительского чата',
    taglineUz: 'Ota-ona chatiga loyiha e’loni',
    reads: ['brief', 'smart', 'gantt'],
    writes: 'parents_letter',
    render: 'markdown',
    system: `Ты — классный руководитель. Напиши короткое тёплое сообщение для родительского чата о новом проекте:
что будет, зачем это детям, ключевые даты и чем родители могут помочь. До 120 слов, без канцелярита.
Верни ТОЛЬКО JSON: {"markdown":"..."}`,
  },
  {
    id: 'retro',
    emoji: '🔁',
    name: 'Фасилитатор ретро',
    nameUz: 'Retro fasilitatori',
    tagline: 'Вопросы для итоговой встречи команды',
    taglineUz: 'Yakuniy uchrashuv uchun savollar',
    reads: ['brief', 'smart', 'risks'],
    writes: 'retro',
    render: 'markdown',
    system: `Ты — фасилитатор. Подготовь сценарий 30-минутной ретроспективы по итогам проекта:
3 блока (что получилось / что мешало / что делаем иначе), по 2–3 вопроса в каждом, и как проверить достижение SMART-цели.
Верни ТОЛЬКО JSON: {"markdown":"..."}`,
  },
];

PM.presets = [
  {
    id: 'flowers',
    label: '🌸 Декор цветов — сбыт и финансы',
    labelUz: '🌸 Gul dekor — sotuv va moliya',
    brief: {
      title: 'Декоративные цветы: сбыт и учёт',
      idea: 'Делаем декоративные цветы, но буксуем на реализации: неясно, кому продавать и как считать финансы (себестоимость, наценка, касса). Нужен понятный канал сбыта и простая модель денег.',
      audience: 'клиентов B2C и точек (события, салоны, корп. заказы)',
      count: 30, deadlineWeeks: 8, budget: '20 000 000 сум',
      team: 'Основатель, Мастер по декору, Бухгалтер / учёт, SMM, Партнёр по логистике',
    },
    briefUz: {
      title: 'Dekorativ gullar: sotuv va hisob',
      idea: 'Dekorativ gullar yasaymiz, lekin sotuvda tiqilib qoldik: kimga sotish va moliyani qanday hisoblash (tannarx, ustama, kassa) noma’lum. Aniq sotuv kanali va oddiy pul modeli kerak.',
      audience: 'B2C mijozlar va nuqtalar (tadbirlar, salonlar, korp. buyurtmalar)',
      count: 30, deadlineWeeks: 8, budget: '20 000 000 so‘m',
      team: 'Asoschi, Dekor ustasi, Buxgalter / hisob, SMM, Logistika hamkori',
    },
  },
  {
    id: 'dildora',
    label: '🥟 Дильдора — полуфабрикаты',
    labelUz: '🥟 Dildora — yarim tayyor mahsulot',
    brief: {
      title: 'Полуфабрикаты: реклама и точки сбыта',
      idea: 'Производим полуфабрикаты, но не знаем, как запустить рекламу, где искать клиентов и в какие торговые точки заходить. Нужна схема продвижения и консультация технолога по продукту/срокам/упаковке.',
      audience: 'семей и точек HoReCa / мини-маркетов',
      count: 15, deadlineWeeks: 10, budget: '25 000 000 сум',
      team: 'Дильдора (основатель), Технолог (консультант), Маркетолог / SMM, Менеджер по точкам, Курьер / логистика',
    },
    briefUz: {
      title: 'Yarim tayyor mahsulot: reklama va savdo nuqtalari',
      idea: 'Yarim tayyor mahsulot ishlab chiqaramiz, lekin reklamani qanday boshlash, mijozni qayerdan topish va qaysi savdo nuqtalariga kirishni bilmaymiz. Marketing sxemasi va texnolog konsultatsiyasi kerak.',
      audience: 'oilalar va HoReCa / mini-market nuqtalari',
      count: 15, deadlineWeeks: 10, budget: '25 000 000 so‘m',
      team: 'Dildora (asoschi), Texnolog (konsultant), Marketolog / SMM, Nuqtalar menejeri, Kuryer / logistika',
    },
  },
  {
    id: 'alisher',
    label: '🧵 Алишер — спецодежда',
    labelUz: '🧵 Alisher — maxsus kiyim',
    brief: {
      title: 'Швейный цех спецодежды: заказы и поставщики',
      idea: 'Шьём спецодежду, но нет стабильного потока заказов и надёжных поставщиков тканей/фурнитуры. «Связанность» процессов слабая: от заявки до отгрузки рвётся цепочка. Нужна карта поставщиков и простой поток заказов.',
      audience: 'B2B-заказчиков (строй tent, клиники, сервисы, школы)',
      count: 12, deadlineWeeks: 12, budget: '40 000 000 сум',
      team: 'Алишер (владелец цеха), Закройщик, Швея-бригадир, Снабженец, Менеджер по заказам',
    },
    briefUz: {
      title: 'Maxsus kiyim sexi: buyurtmalar va yetkazib beruvchilar',
      idea: 'Maxsus kiyim tikamiz, lekin barqaror buyurtma oqimi va ishonchli mato/furnitura yetkazib beruvchilar yo‘q. Jarayonlar bog‘liqligi zaif: arizadan jo‘natmagacha zanjir uziladi. Yetkazib beruvchilar xaritasi va oddiy buyurtma oqimi kerak.',
      audience: 'B2B buyurtmachilar (qurilish, klinika, servis, maktab)',
      count: 12, deadlineWeeks: 12, budget: '40 000 000 so‘m',
      team: 'Alisher (sex egasi), Kesuvchi, Tikuvchi-brigada, Ta’minotchi, Buyurtmalar menejeri',
    },
  },
  {
    id: 'umida',
    label: '👗 Умида — пошив без рекламы',
    labelUz: '👗 Umida — reklamasiz tikuv',
    brief: {
      title: 'Цех пошива: реклама и реализация',
      idea: 'Есть цех по пошиву, но нет реализации и рекламы: клиенты не узнают о нас. Нужен минимальный маркетинговый контур (что шить под спрос, где показывать, как принимать заказы) без большого бюджета.',
      audience: 'частных заказчиков и небольших магазинов',
      count: 20, deadlineWeeks: 8, budget: '10 000 000 сум',
      team: 'Умида (основатель), Швея, SMM / контент, Приём заказов, Доставка',
    },
    briefUz: {
      title: 'Tikuv sexi: reklama va sotuv',
      idea: 'Tikuv sexi bor, lekin sotuv va reklama yo‘q: mijozlar bizni bilmaydi. Katta byudjetsiz minimal marketing konturi kerak (nima tikish, qayerda ko‘rsatish, buyurtmani qanday qabul qilish).',
      audience: 'xususiy buyurtmachilar va kichik do‘konlar',
      count: 20, deadlineWeeks: 8, budget: '10 000 000 so‘m',
      team: 'Umida (asoschi), Tikuvchi, SMM / kontent, Buyurtma qabul, Yetkazib berish',
    },
  },
  {
    id: 'ai-labels',
    label: '🏷️ Спецпроект: AI-этикетки',
    labelUz: '🏷️ Maxsus loyiha: AI-etiketkalar',
    brief: {
      title: 'AI-поиск / дизайн этикеток под заказ',
      idea: 'Спецпроект: ИИ помогает найти или собрать этикетку под бренд заказчика (пример — как у Coca-Cola): стиль, текст, размеры, варианты под тираж. Цель — прототип сервиса «заказ → 3 варианта этикетки за 1 визит».',
      audience: 'малых производств и брендов (напитки, еда, косметика)',
      count: 5, deadlineWeeks: 6, budget: '15 000 000 сум',
      team: 'Продакт, Дизайнер этикеток, AI/промпт-инженер, Юрист (ТМ), Пилотный клиент',
    },
    briefUz: {
      title: 'AI bilan buyurtma asosida etiketka dizayni',
      idea: 'Maxsus loyiha: AI mijoz brendi uchun etiketka topish yoki yig‘ishga yordam beradi (Coca-Cola misoli): uslub, matn, o‘lcham, tiraj variantlari. Maqsad — «buyurtma → 1 tashrifda 3 variant» prototipi.',
      audience: 'kichik ishlab chiqarish va brendlar (ichimlik, oziq-ovqat, kosmetika)',
      count: 5, deadlineWeeks: 6, budget: '15 000 000 so‘m',
      team: 'Product, Etiketka dizayneri, AI/prompt-muhandis, Yurist (TM), Pilot mijoz',
    },
  },
  {
    id: 'robotics',
    label: '🤖 (школа) Кружок робототехники',
    labelUz: '🤖 (maktab) Robototexnika to‘garagi',
    brief: {
      title: 'Кружок робототехники',
      idea: 'Хотим, чтобы дети увлеклись техникой и программированием',
      audience: 'учеников 5–7 классов',
      count: 24, deadlineWeeks: 10, budget: '15 000 000 сум',
      team: 'Директор, Учитель информатики, Завхоз, Классные руководители, Родительский комитет',
    },
    briefUz: {
      title: 'Robototexnika to‘garagi',
      idea: 'Bolalar texnika va dasturlashga qiziqsin deb xohlaymiz',
      audience: '5–7-sinf o‘quvchilari',
      count: 24, deadlineWeeks: 10, budget: '15 000 000 so‘m',
      team: 'Direktor, Informatika o‘qituvchisi, Xo‘jalik mudiri, Sinf rahbarlari, Ota-ona qo‘mitasi',
    },
  },
];
