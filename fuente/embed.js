/* ============================================================
   CHAT IA DENTRO DE LLAMA CHAT
   Cuando esta página va dentro de Llama Chat (iframe con ?embed), su interfaz se oculta y hace
   de «llama-server virtual»: Llama Chat le pide la lista de modelos, cargar, generar y las
   herramientas, y aquí lo hacen los motores de siempre (WebLLM, llama.cpp, Ollama/LM Studio…).
   Los paneles propios (voz, memoria, catálogo, tareas, agente, descargas…) se abren encima.
   ============================================================ */
const EMBED = window.parent !== window && /[?&]embed\b/.test(location.search);
let brSysOverride = null, brLastAnswer = "";
if (EMBED) (() => {
  document.documentElement.classList.add("embed");
  const host = window.parent;
  const post = o => { try { host.postMessage(Object.assign({ chatia: 1 }, o), "*"); } catch (e) { /* sin padre */ } };
  const hostCall = (fn, ...args) => post({ ev: "host", fn, args });

  /* ---- avisos: van a Llama Chat como notificaciones ---- */
  const notify0 = notify;
  let lastNote = "";
  notify = function (text, ms) { notify0(text, ms); if (text && text !== lastNote) { lastNote = text; hostCall("toast", text); setTimeout(() => { if (lastNote === text) lastNote = ""; }, 4000); } };

  /* ---- panel «Chat IA»: atajos + los ajustes de siempre ---- */
  const hub = document.createElement("dialog");
  hub.id = "hubDlg"; hub.className = "dlg6 wide";
  hub.innerHTML = `<div class="cat-top"><div class="cat-title"><h2>Chat IA</h2><button class="btn sm" id="hubClose" type="button">Cerrar</button></div>
    <p class="hint" style="margin:4px 0 0" id="hubState"></p>
    <div class="row hubgrid">
      <button class="btn primary sm" data-o="voice" type="button">Modo voz</button>
      <button class="btn sm" data-o="catalog" type="button">Catálogo de modelos</button>
      <button class="btn sm" data-o="local" type="button">Modelos de mi equipo</button>
      <button class="btn sm" data-o="memory" type="button">Memoria</button>
      <button class="btn sm" data-o="tasks" type="button">Tareas</button>
      <button class="btn sm" data-o="tools" type="button">Agente y herramientas</button>
      <button class="btn sm" data-o="cmds" type="button">Comandos y skills</button>
      <button class="btn sm" data-o="folder" type="button">Carpeta de trabajo</button>
      <button class="btn sm" data-o="browser" type="button">Navegador</button>
      <button class="btn sm" data-o="downloads" type="button">Mis descargas</button>
      <button class="btn sm" data-o="classic" type="button">Abrir la interfaz clásica</button>
    </div></div><div class="d6body" id="hubBody"></div>`;
  document.body.appendChild(hub);
  $("#hubBody").appendChild(el.settings);
  el.settings.hidden = false;
  $("#hubClose").addEventListener("click", () => hub.close());
  hub.addEventListener("click", e => { if (e.target === hub) hub.close(); const b = e.target.closest("[data-o]"); if (b) { hub.close(); openPanel(b.dataset.o); } });
  const css = document.createElement("style");
  css.textContent = `html.embed,html.embed body{background:transparent!important;overflow:hidden}
    html.embed #app{display:none!important}
    html.embed #hubDlg #settings{display:block!important;position:static!important;width:auto!important;max-height:none!important;border:0!important;padding:0!important;background:none!important;box-shadow:none!important}
    html.embed #hubDlg #settings>h3{display:none}
    .hubgrid{flex-wrap:wrap;gap:6px;margin-top:10px}`;
  document.head.appendChild(css);

  function hubState() {
    const s = { idle: "Ningún modelo cargado.", loading: "Cargando modelo…", error: "Error al cargar: " + el.loadErr.textContent, generating: "Generando…" }[status];
    $("#hubState").textContent = s || (loadedKey ? `Cargado: ${MODELS[loadedKey.model].name} · contexto ${nf0.format(loadedKey.ctx)} · ${loadedKey.eng === "gguf" ? "llama.cpp" + (loadedKey.gpu ? " (GPU)" : " (CPU)") : loadedKey.eng === "remote" ? "programa del equipo" : "WebLLM (GPU)"}` : "");
  }
  function openPanel(what) {
    switch (what) {
      case "voice": el.btnVoice.click(); break;
      case "catalog": openCatalog(); autoLocal(); break;
      case "local": openLocal(true); break;
      case "memory": el.btnMem.click(); break;
      case "tasks": el.btnTasks.click(); break;
      case "tools": openTools("tools"); break;
      case "cmds": openTools("cmds"); break;
      case "folder": E6.tbFolder.click(); break;
      case "browser": brOpenPanel(""); break;
      case "downloads": openDownloads(); break;
      case "classic": window.open(location.pathname, "_blank"); break;
      default: hubState(); if (!hub.open) hub.showModal();
    }
  }

  /* ---- la capa se ve solo mientras hay un panel abierto ---- */
  let ovOn = null;
  const ovCheck = () => { const on = !!document.querySelector("dialog[open]"); if (on !== ovOn) { ovOn = on; post({ ev: "overlay", on }); } };
  new MutationObserver(ovCheck).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  setInterval(ovCheck, 500);

  /* ---- elegir un modelo en el catálogo o en «mi equipo» lo elige también en Llama Chat ---- */
  const pick0 = pickModel;
  pickModel = function (key) {
    const n0 = notify; notify = () => {};
    try { pick0(key); } finally { notify = n0; }
    if (settings.model === key) { hostCall("selectModel", key); pushModels(true); notify(`Modelo elegido: ${MODELS[key].name}. Se carga al enviar el primer mensaje.`); }
  };
  let modelsSig = "";
  function pushModels(force) { const sig = Object.keys(MODELS).join(","); if (force || sig !== modelsSig) { modelsSig = sig; post({ ev: "models" }); } }
  setInterval(() => pushModels(false), 2000);

  /* ---- tareas: se mandan al chat de Llama Chat con el modelo de tareas ---- */
  runTasks = async function () {
    const todo = tasks.filter(t => t.status !== "done");
    if (!todo.length) { notify("No hay tareas pendientes."); return; }
    if (voice.active) voExit(true);
    const tgt = taskTarget();
    const text = `Haz estas tareas una por una, en orden. Para cada una escribe «Tarea N» y el resultado:\n` + todo.map((t, i) => `${i + 1}. ${t.text}`).join("\n");
    for (const t of todo) { t.status = "done"; t.result = "Enviada al chat"; }
    saveTasks(); renderTasks();
    if (el.taskDlg.open) el.taskDlg.close();
    hostCall("selectModel", tgt.model);
    setTimeout(() => hostCall("send", text), 400);
  };

  /* ---- estado para el feed /models/sse ---- */
  let lastSig = "", loadingId = null, loadPct = 0;
  onLoadProgress = (label, pct) => { loadPct = pct; sendState(); };
  function sendState() {
    const s = { status, loaded: loadedKey && (status === "ready" || status === "generating") ? loadedKey.model : null, loading: status === "loading" ? (loadingId || settings.model) : null, pct: loadPct };
    const sig = JSON.stringify(s); if (sig !== lastSig) { lastSig = sig; post(Object.assign({ ev: "state" }, s)); }
    if (hub.open) hubState();
  }
  setInterval(sendState, 300);

  /* ---- servidor virtual ---- */
  const waitFor = (fn, ms = 600000) => new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (fn()) { clearInterval(t); res(); } else if (Date.now() - t0 > ms) { clearInterval(t); rej(new Error("Tiempo de espera agotado")); } }, 60); });
  const modalities = m => { const i = ["text"]; if (m.id === LFM3A || (m.tags || []).includes("audio")) i.push("audio"); return i; };

  function list() {
    return Object.keys(MODELS).filter(id => !pasteOnly(MODELS[id])).map(id => {
      const m = MODELS[id];
      return {
        id, name: m.name, cached: isLocal(m) || !!cachedFlags[m.f16] || !!cachedFlags[m.f32],
        ctx: Math.min(CTX_MAX, m.cmax || 4096), mb: m.mb || 0, eng: m.eng || "webllm",
        input: modalities(Object.assign({ id }, m)), q: m.q || 0, tags: m.tags || [],
        fit: hw ? fitInfo(m).rank : 1, main: id === settings.model
      };
    });
  }
  async function load(id) {
    const m = MODELS[id]; if (!m) throw new Error("Modelo desconocido: " + id);
    await waitFor(() => !!hw, 30000).catch(() => {});
    if (status === "generating") { stopGeneration(); await waitFor(() => status !== "generating", 20000); }
    if (status === "loading") await waitFor(() => status !== "loading");
    if (loadedKey && loadedKey.model === id && status === "ready") return { ok: true };
    if (voice.active) voExit(true);
    settings.model = id;
    const mc = hw ? maxCtxFor(id, hw) : 2048, cap = Math.min(CTX_MAX, m.cmax || CTX_MAX);
    settings.ctx = mc >= 512 ? clamp(Math.min(mc, Math.max(settings.ctx, 1024)), CTX_MIN, cap) : CTX_MIN;
    saveState(); syncUI();
    loadingId = id; loadPct = 0; sendState();
    try { await loadModel({ model: id, ctx: settings.ctx }); } finally { loadingId = null; }
    sendState();
    if (status !== "ready" || !loadedKey) {
      const why = !el.loadErr.hidden && el.loadErr.textContent ? el.loadErr.textContent : (hw && hw.webgpu === false ? "Tu navegador no tiene WebGPU: elige un modelo «llama.cpp (GGUF)» o uno de tu equipo." : "No se pudo cargar el modelo.");
      throw new Error(why);
    }
    refreshCached().then(() => pushModels(true));
    return { ok: true };
  }
  async function unload() {
    if (status === "generating") { stopGeneration(); await waitFor(() => status !== "generating", 20000); }
    try { if (engine) await engine.unload(); } catch (e) { /* ya descargado */ }
    loadedKey = null; setStatus("idle"); sendState();
    return { ok: true };
  }

  /* herramientas del agente como «herramientas del servidor» de Llama Chat */
  function schemaOf(t) {
    const props = {}; let sample = null;
    try { sample = JSON.parse(String(t.args).match(/\{[^}]*\}/)[0]); } catch (e) { sample = {}; }
    for (const [k, v] of Object.entries(sample || {})) props[k] = { type: typeof v === "number" ? "integer" : typeof v === "boolean" ? "boolean" : "string" };
    return { type: "object", properties: props };
  }
  function tools() {
    if (!settings.agent) return [];
    return enabledTools().map(t => ({
      display_name: t.label, tool: t.id, type: "server", permissions: { write: !!t.w }, uses_cwd: false,
      definition: { type: "function", function: { name: t.id, description: `${t.desc}. Ejemplo: ${t.args}`, parameters: schemaOf(t) } }
    }));
  }
  async function tool(name, params) {
    try { return { plain_text_response: await runTool({ name, args: params || {} }) }; }
    catch (e) { return { error: String((e && e.message) || e) }; }
  }

  /* ---- generación ---- */
  let chain = Promise.resolve(), curGen = null;
  const textOfPart = c => typeof c === "string" ? c : Array.isArray(c) ? c.map(p => p.type === "text" ? p.text : p.type === "image_url" ? "[Imagen adjunta: este modelo no puede verla]" : p.type === "input_audio" ? "[Audio adjunto]" : "").filter(Boolean).join("\n") : "";
  const parseArgs = a => { if (a && typeof a === "object") return a; try { return JSON.parse(a || "{}"); } catch (e) { return looseJson(a) || {}; } };
  function toolsPrompt(defs) {
    return "Puedes usar herramientas. Para usar una, responde SOLO con este bloque y detente:\n<tool_call>\n{\"name\": \"herramienta\", \"arguments\": {...}}\n</tool_call>\n" +
      "Recibirás el resultado dentro de <tool_response>. Una herramienta por turno; no inventes resultados. Cuando tengas lo necesario, responde con texto normal.\nHerramientas:\n" +
      defs.map(d => { const f = d.function || d; const p = Object.keys((f.parameters && f.parameters.properties) || {}); return `- ${f.name}(${p.join(", ")}): ${cutText(String(f.description || "").replace(/\s+/g, " "), 160)}`; }).join("\n");
  }
  const HOLD = { a: ["<tool_call>", "<think>"], r: ["</think>"] };
  function heldLen(s, tags) {
    const i = s.lastIndexOf("<"); if (i < 0 || s.length - i > 12) return s.length;
    const tail = s.slice(i);
    return tags.some(t => t.startsWith(tail) && t !== tail) ? i : s.length;
  }
  function splitRaw(raw) {
    let r = "", a = raw;
    const s = raw.indexOf("<think>");
    if (s >= 0 && !raw.slice(0, s).trim()) {
      const e = raw.indexOf("</think>", s);
      if (e < 0) { r = raw.slice(s + 7); a = ""; } else { r = raw.slice(s + 7, e); a = raw.slice(e + 8); }
    }
    const tc = a.indexOf("<tool_call>"); if (tc >= 0) a = a.slice(0, tc);
    return { r: r.replace(/^\s+/, ""), a: a.replace(/^\s+/, ""), call: tc >= 0 };
  }

  async function chat(req, emit, ctl) {
    if (req.model && MODELS[req.model] && !(loadedKey && loadedKey.model === req.model && status === "ready")) await load(req.model);
    if (status === "loading") await waitFor(() => status !== "loading");
    if (status !== "ready" || !engine || !loadedKey) throw new Error("No hay ningún modelo cargado. Elige uno en el selector de modelos.");
    const model = MODELS[loadedKey.model], ctx = loadedKey.ctx;
    const defs = settings.agent && Array.isArray(req.tools) && req.tools.length ? req.tools : null;
    const sysExtra = [], conv = [];
    let lastUser = null;
    for (const msg of req.messages || []) {
      const text = textOfPart(msg.content);
      if (msg.role === "system") { if (text.trim()) sysExtra.push(text.trim()); continue; }
      let item;
      if (msg.role === "tool") item = { role: "user", text: `<tool_response>\n${cutText(text, 6000)}\n</tool_response>`, tool: true };
      else if (msg.role === "assistant") {
        let t = (msg.reasoning_content ? "" : "") + (text || "");
        for (const tc of msg.tool_calls || []) if (tc.function) t += `\n<tool_call>\n${JSON.stringify({ name: tc.function.name, arguments: parseArgs(tc.function.arguments) })}\n</tool_call>`;
        item = { role: "assistant", raw: t.trim() };
      } else item = { role: "user", text };
      const prev = conv[conv.length - 1];
      if (prev && prev.role === item.role) { if (item.role === "user") prev.text += "\n\n" + item.text; else prev.raw += "\n\n" + item.raw; prev.tool = prev.tool && item.tool; }
      else conv.push(Object.assign({ id: uid() }, item));
    }
    for (const c of conv) if (c.role === "user" && !c.tool) lastUser = c;
    const endsWithUser = conv.length && conv[conv.length - 1].role === "user" && !conv[conv.length - 1].tool;
    if (!conv.length || conv[conv.length - 1].role !== "user") throw new Error("Falta el mensaje del usuario.");

    const agent0 = settings.agent; settings.agent = false;
    let base; try { base = systemText(); } finally { settings.agent = agent0; }
    if (model.nosys) brSysOverride = "";
    else brSysOverride = [base, ...sysExtra, defs ? toolsPrompt(defs) : ""].filter(Boolean).join("\n\n");

    let attempt = 0, factor = 1, raw = "", n = 0, usage = null, finish = null, tFirst = 0, sentR = 0, sentA = 0, pl = null;
    const t0 = performance.now();
    setStatus("generating");
    curGen = { stop: () => { try { engine.interruptGenerate(); } catch (e) { /* ya parado */ } } };
    try {
      while (true) {
        pl = buildPayload(conv, factor);
        const r2 = {
          messages: pl.messages, stream: true, stream_options: { include_usage: true },
          temperature: typeof req.temperature === "number" ? req.temperature : settings.temp,
          top_p: typeof req.top_p === "number" ? req.top_p : (settings.think || model.think === "always") ? 0.95 : 0.8,
          presence_penalty: model.presence !== undefined ? model.presence : 0.4,
          max_tokens: clamp(ctx - pl.estPrompt - 24, 48, req.max_tokens > 0 ? req.max_tokens : 3072)
        };
        if (model.think === "qwen") r2.extra_body = { enable_thinking: thinkOn() };
        if (defs) r2.stop = ["</tool_call>"];
        try {
          raw = ""; n = 0; sentR = 0; sentA = 0;
          const stream = await engine.chat.completions.create(r2);
          for await (const chunk of stream) {
            if (ctl.aborted) { curGen.stop(); }
            const ch = chunk.choices && chunk.choices[0];
            const d = ch && ch.delta;
            if (d && d.reasoning_content) { emit({ reasoning_content: d.reasoning_content }); n++; }
            if (d && d.content) {
              if (model.thinkPre && n === 0 && !raw) raw = /^\s*<think>/.test(d.content) ? "" : "<think>\n";
              raw += d.content; n++;
              if (!tFirst) tFirst = performance.now();
              const sp = splitRaw(raw);
              const rl = heldLen(sp.r, HOLD.r), al = sp.call ? sp.a.length : heldLen(sp.a, HOLD.a);
              if (rl > sentR && !sp.a) { emit({ reasoning_content: sp.r.slice(sentR, rl) }); sentR = rl; }
              else if (sp.r.length > sentR && sp.a) { emit({ reasoning_content: sp.r.slice(sentR) }); sentR = sp.r.length; }
              if (al > sentA) { emit({ content: sp.a.slice(sentA, al) }); sentA = al; }
            }
            if (ch && ch.finish_reason) finish = ch.finish_reason;
            if (chunk.usage) usage = chunk.usage;
          }
          break;
        } catch (e) {
          const msg = String((e && e.message) || e);
          if (/context ?window|ContextWindowSizeExceeded|exceeds the available context/i.test((e && e.name) + " " + msg) && attempt < 2 && !sentA && !sentR) { attempt++; factor *= 0.6; continue; }
          throw new Error(friendlyError(e));
        }
      }
      const sp = splitRaw(raw);
      if (sp.r.length > sentR && !sp.a) emit({ reasoning_content: sp.r.slice(sentR) });
      if (sp.a.length > sentA) emit({ content: sp.a.slice(sentA) });
      let toolCall = null;
      if (defs) {
        const c = parseCall(raw.slice(raw.indexOf("</think>") >= 0 ? raw.indexOf("</think>") + 8 : 0));
        if (c && !c.bad && defs.some(d => (d.function || d).name === c.name)) toolCall = c;
      }
      const tokens = (usage && usage.completion_tokens) || n;
      const ms = performance.now() - (tFirst || t0);
      const timings = { prompt_n: (usage && usage.prompt_tokens) || pl.estPrompt, prompt_ms: (tFirst || performance.now()) - t0, predicted_n: tokens, predicted_ms: Math.max(1, ms) };
      if (toolCall) {
        emit({ tool_calls: [{ index: 0, id: "call_" + uid(), type: "function", function: { name: toolCall.name, arguments: JSON.stringify(toolCall.args || {}) } }] });
        emit(null, "tool_calls", timings);
      } else {
        emit(null, ctl.aborted ? "stop" : finish === "length" ? "length" : "stop", timings);
        if (sp.a.trim()) brLastAnswer = sp.a.trim();
        if (endsWithUser && lastUser && sp.a.trim() && !ctl.aborted) memStoreExchange({ id: lastUser.id, text: lastUser.text }, { id: uid(), raw: sp.a });
      }
      if (sp.a.length > 60 && tokens > 12) cpt = clamp(cpt * 0.7 + (sp.a.length / tokens) * 0.3, 1.8, 5);
    } finally {
      brSysOverride = null; curGen = null;
      if (status === "generating") setStatus("ready");
      saveState();
    }
  }

  /* ---- comandos «/» que llegan del selector de Llama Chat ---- */
  async function slash(name, args) {
    const before = el.notice.textContent;
    el.notice.textContent = "";
    const r = await slashRun("/" + name + (args ? " " + args : ""));
    const note = el.notice.textContent || "";
    if (!note) el.notice.textContent = before;
    if (r && typeof r === "object" && r.send) return { send: r.send };
    return { ok: !!r, message: r ? "" : note };
  }

  /* ---- mensajes del padre ---- */
  const ctls = new Map();
  window.addEventListener("message", async ev => {
    const d = ev.data; if (!d || d.chatia !== 1 || ev.source !== host) return;
    if (d.m === "abort") { const c = ctls.get(d.ref); if (c) { c.aborted = true; if (curGen) curGen.stop(); } return; }
    if (d.m === "open") { openPanel(d.a); return; }
    const reply = (r, err) => post({ id: d.id, r, err: err ? String((err && err.message) || err) : undefined });
    try {
      switch (d.m) {
        case "list": reply(list()); break;
        case "load": reply(await load(d.a)); break;
        case "unload": reply(await unload()); break;
        case "tools": reply(tools()); break;
        case "tool": reply(await tool(d.a.tool, d.a.params)); break;
        case "slash": reply(await slash(d.a.name, d.a.args)); break;
        case "chat": {
          const ctl = { aborted: false }; ctls.set(d.id, ctl);
          const run = () => chat(d.a, (delta, fin, timings) => post({ id: d.id, chunk: { delta, fin, timings } }), ctl);
          const p = chain.then(run, run); chain = p.catch(() => {});
          try { await p; reply({ done: true }); } catch (e) { reply(null, e); } finally { ctls.delete(d.id); }
          break;
        }
        default: reply(null, "Método desconocido: " + d.m);
      }
    } catch (e) { reply(null, e); }
  });
  window.__ciEval = code => eval(code);          // para depurar desde la consola
  post({ ev: "ready" });
  sendState();
  waitFor(() => !!hw, 60000).then(() => refreshCached()).then(() => pushModels(true), () => {});
})();
