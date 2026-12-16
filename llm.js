window.PM = window.PM || {};

(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* Only the memory keys an agent declares in `reads` are passed to it. */
  function buildMessages(agent, memory) {
    const context = {};
    agent.reads.forEach(k => { if (memory[k] !== undefined) context[k] = memory[k]; });
    const langNote = (window.PM && PM.lang === 'uz')
      ? '\n\nIMPORTANT: Answer in Uzbek (Latin script). All JSON string values must be in Uzbek Latin.'
      : '\n\nIMPORTANT: Answer in Russian. All JSON string values must be in Russian.';
    return [
      { role: 'system', content: agent.system + langNote },
      { role: 'user', content: (PM.lang === 'uz' ? 'Kirish ma’lumotlari (JSON):\n' : 'Входные данные (JSON):\n') + JSON.stringify(context, null, 2) },
    ];
  }

  function extractJson(text) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const body = fenced ? fenced[1] : text;
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('Модель не вернула JSON');
    return JSON.parse(body.slice(start, end + 1));
  }

  async function callLive(messages, s) {
    const url = s.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.apiKey };
    const baseBody = {
      model: s.model,
      temperature: Number(s.temperature) || 0.3,
      messages,
    };
    let res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...baseBody, response_format: { type: 'json_object' } }),
    });
    if (!res.ok) {
      const errText = await res.text();
      // Some Gemini / proxies reject response_format — retry plain chat.
      if (res.status === 400 && /response_format|json_object/i.test(errText)) {
        res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(baseBody) });
        if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`);
      } else {
        throw new Error(`API ${res.status}: ${errText.slice(0, 300)}`);
      }
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  }

  /* Returns { messages, raw, output, ms } — everything the "under the hood" panel shows. */
  PM.runAgent = async function (agent, memory, settings) {
    const messages = buildMessages(agent, memory);
    const t0 = performance.now();
    let raw;
    if (settings.mode === 'live') {
      if (!settings.apiKey) throw new Error('Не указан API-ключ (Настройки → Live)');
      raw = await callLive(messages, settings);
    } else {
      await sleep(600 + Math.random() * 700);
      raw = JSON.stringify(PM.mock.run(agent, memory.brief, memory), null, 2);
    }
    const output = extractJson(raw);
    return { messages, raw, output, ms: Math.round(performance.now() - t0) };
  };

  PM.testConnection = async function (settings) {
    const raw = await callLive([
      { role: 'system', content: 'Ответь JSON {"ok":true,"hello":"<приветствие на русском>"}' },
      { role: 'user', content: 'ping' },
    ], settings);
    return extractJson(raw);
  };
})();
