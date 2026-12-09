/*
 * Chat IA · llama-server virtual para Llama Chat.
 *
 * Llama Chat habla con un llama-server por HTTP. Este script, que va antes que la app, responde
 * esas peticiones en el propio navegador: los modelos, la carga y la generación los hace la página
 * oculta chatia.html (WebLLM, llama.cpp en WebAssembly, Ollama/LM Studio del equipo…), con la que
 * habla por postMessage. Si config.json nombra un llama-server real, no se toca nada.
 */
(() => {
	'use strict';
	const realFetch = window.fetch.bind(window);
	const BASE = new URL('.', location.href);
	const FRAME_URL = new URL('chatia.html?embed=1', BASE).href;
	const enc = new TextEncoder();

	/* ---------- la página de motores ---------- */
	let frame = null, ready = false, readyWait = [];
	let seq = 0;
	const pending = new Map();
	const state = { loaded: null, loading: null, pct: 0, status: 'idle' };
	const failed = new Set();
	let models = [];

	function whenReady() {
		return ready ? Promise.resolve() : new Promise((r) => readyWait.push(r));
	}
	function mount() {
		if (frame) return;
		frame = document.createElement('iframe');
		frame.src = FRAME_URL;
		frame.title = 'Chat IA';
		frame.setAttribute('allow', 'microphone; autoplay; clipboard-read; clipboard-write; local-network-access; storage-access');
		frame.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;border:0;z-index:2147483000;background:transparent;color-scheme:normal;visibility:hidden;pointer-events:none';
		frame.setAttribute('allowtransparency', 'true');
		(document.body || document.documentElement).appendChild(frame);
	}
	if (document.body) mount();
	else document.addEventListener('DOMContentLoaded', mount);

	function rpc(m, a, onChunk) {
		const id = ++seq;
		rpc.last = id;
		return whenReady().then(
			() =>
				new Promise((resolve, reject) => {
					pending.set(id, { resolve, reject, onChunk });
					frame.contentWindow.postMessage({ chatia: 1, id, m, a }, '*');
				})
		);
	}
	const send = (m, a) => whenReady().then(() => frame.contentWindow.postMessage({ chatia: 1, m, a }, '*'));

	window.addEventListener('message', (ev) => {
		const d = ev.data;
		if (!d || d.chatia !== 1 || !frame || ev.source !== frame.contentWindow) return;
		if (d.id && pending.has(d.id)) {
			const p = pending.get(d.id);
			if (d.chunk) return p.onChunk && p.onChunk(d.chunk);
			pending.delete(d.id);
			return d.err ? p.reject(new Error(d.err)) : p.resolve(d.r);
		}
		switch (d.ev) {
			case 'ready':
				ready = true;
				readyWait.splice(0).forEach((r) => r());
				refreshModels();
				break;
			case 'overlay':
				frame.style.visibility = d.on ? 'visible' : 'hidden';
				frame.style.pointerEvents = d.on ? 'auto' : 'none';
				if (d.on) frame.focus();
				break;
			case 'state':
				onState(d);
				break;
			case 'models':
				refreshModels();
				break;
			case 'host': {
				const h = window.__chatiaHost;
				const f = h && h[d.fn];
				if (typeof f === 'function') Promise.resolve(f(...(d.args || []))).catch((e) => console.warn('[chatia]', e));
				break;
			}
		}
	});

	window.__chatia = {
		slash: (name, args) => rpc('slash', { name, args }),
		open: (what) => {
			mount();
			send('open', what);
		}
	};
	window.__chatiaOpen = window.__chatia.open;

	/* ---------- feed /models/sse ---------- */
	const sseClients = new Set();
	function sse(obj) {
		const line = enc.encode(`data: ${JSON.stringify(obj)}\n\n`);
		for (const c of sseClients) {
			try {
				c.enqueue(line);
			} catch (e) {
				sseClients.delete(c);
			}
		}
	}
	const status = (model, value, extra) => sse({ model, event: 'status_change', data: Object.assign({ status: value }, extra || {}) });
	function onState(s) {
		const prev = { ...state };
		Object.assign(state, { loaded: s.loaded, loading: s.loading, pct: s.pct, status: s.status });
		if (prev.loaded && prev.loaded !== s.loaded) status(prev.loaded, 'unloaded', { exit_code: 0 });
		if (s.loading) {
			failed.delete(s.loading);
			status(s.loading, 'loading', { progress: { stages: ['text_model'], current: 'text_model', value: Math.min(0.99, (s.pct || 0) / 100) } });
		} else if (prev.loading && prev.loading !== s.loaded) {
			if (s.status === 'error') {
				failed.add(prev.loading);
				status(prev.loading, 'failed');
			} else status(prev.loading, 'unloaded', { exit_code: 0 });
		}
		if (s.loaded && s.loaded !== prev.loaded) status(s.loaded, 'loaded');
	}

	async function refreshModels() {
		try {
			models = await rpc('list');
			sse({ model: '', event: 'models_reload' });
		} catch (e) {
			console.warn('[chatia] list', e);
		}
	}

	/* ---------- respuestas ---------- */
	const json = (obj, code = 200) => new Response(JSON.stringify(obj), { status: code, headers: { 'content-type': 'application/json' } });
	const err = (message, code = 500, type = 'server_error') => json({ error: { code, message, type } }, code);

	function statusOf(id) {
		if (state.loaded === id) return 'loaded';
		if (state.loading === id) return 'loading';
		if (failed.has(id)) return 'failed';
		return 'unloaded';
	}
	function entry(m) {
		return {
			id: m.id,
			name: m.name,
			object: 'model',
			owned_by: m.eng === 'remote' ? 'equipo' : m.eng === 'gguf' ? 'llama.cpp (wasm)' : 'webllm',
			created: 0,
			in_cache: !!m.cached,
			path: m.id,
			status: { value: statusOf(m.id) },
			can_remove: false,
			aliases: m.name && m.name !== m.id ? [m.name] : [],
			tags: m.tags || [],
			architecture: { input_modalities: m.input || ['text'] },
			context_length: m.ctx
		};
	}
	function modelsList() {
		const sorted = models.slice().sort((a, b) => (b.main - a.main) || (b.cached - a.cached) || ((b.fit || 0) - (a.fit || 0)) || ((b.q || 0) - (a.q || 0)));
		return { object: 'list', data: sorted.map(entry) };
	}
	function props(id) {
		const m = models.find((x) => x.id === id);
		const loaded = id && state.loaded === id;
		const p = {
			default_generation_settings: {
				id: 0, id_task: -1, n_ctx: m ? m.ctx : 4096, speculative: false, is_processing: false,
				params: { n_predict: -1, temperature: 0.7, top_k: 40, top_p: 0.8, min_p: 0.05, max_tokens: -1, stream: true, samplers: [], stop: [] }
			},
			total_slots: 1,
			model_path: m ? m.id : '',
			role: id ? 'model' : 'router',
			modalities: { vision: false, audio: !!(m && (m.input || []).includes('audio') && loaded), video: false },
			chat_template: '',
			bos_token: '',
			eos_token: '',
			build_info: 'chat-ia (llama-server virtual en el navegador)',
			ui_settings: {}
		};
		if (!id) p.role = 'router';
		return p;
	}

	function sseStream(onStart, signal) {
		let ctrl;
		const body = new ReadableStream({
			start(c) {
				ctrl = c;
				onStart(c);
			},
			cancel() {
				sseClients.delete(ctrl);
			}
		});
		if (signal)
			signal.addEventListener('abort', () => {
				sseClients.delete(ctrl);
				try {
					ctrl.error(new DOMException('Aborted', 'AbortError'));
				} catch (e) {
					/* ya cerrado */
				}
			});
		return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
	}

	function chatCompletion(body, signal) {
		const created = Math.floor(Date.now() / 1000);
		const cid = 'chatcmpl-' + Math.random().toString(36).slice(2);
		const model = body.model || state.loaded || '';
		const chunk = (delta, finish, timings) => {
			const o = { id: cid, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta: delta || {}, finish_reason: finish || null }] };
			if (timings) o.timings = timings;
			return o;
		};
		if (body.stream === false) {
			// sin streaming (p. ej. títulos): se junta todo
			let content = '', reasoning = '', calls = null, fin = 'stop';
			return rpc('chat', body, (c) => {
				if (c.delta && c.delta.content) content += c.delta.content;
				if (c.delta && c.delta.reasoning_content) reasoning += c.delta.reasoning_content;
				if (c.delta && c.delta.tool_calls) calls = c.delta.tool_calls;
				if (c.fin) fin = c.fin;
			}).then(
				() => json({ id: cid, object: 'chat.completion', created, model, choices: [{ index: 0, finish_reason: fin, message: { role: 'assistant', content, reasoning_content: reasoning || undefined, tool_calls: calls || undefined } }] }),
				(e) => err(e.message)
			);
		}
		let id = 0, closed = false;
		return sseStream((c) => {
			const put = (o) => {
				if (!closed) c.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`));
			};
			put(chunk({ role: 'assistant', content: '' }));
			const p = rpc('chat', body, (ch) => put(chunk(ch.delta, ch.fin, ch.timings)));
			id = rpc.last; // el id de esta petición, para poder pararla
			p.then(
				() => {
					if (!closed) {
						c.enqueue(enc.encode('data: [DONE]\n\n'));
						closed = true;
						c.close();
					}
				},
				(e) => {
					if (!closed) {
						put({ error: { code: 500, message: e.message, type: 'server_error' } });
						closed = true;
						try { c.close(); } catch (x) { /* ya cerrado */ }
					}
				}
			);
		}, signal && (() => {
			signal.addEventListener('abort', () => {
				closed = true;
				if (frame) frame.contentWindow.postMessage({ chatia: 1, m: 'abort', ref: id }, '*');
			});
			return signal;
		})());
	}

	async function handle(url, init, method) {
		const p = url.pathname.slice(BASE.pathname.length - 1).replace(/\/+$/, '') || '/';
		const readBody = async () => {
			try {
				return init && init.body ? JSON.parse(typeof init.body === 'string' ? init.body : await new Response(init.body).text()) : {};
			} catch (e) {
				return {};
			}
		};
		const signal = init && init.signal;
		switch (p) {
			case '/props': {
				await whenReady();
				return json(props(url.searchParams.get('model')));
			}
			case '/models':
			case '/v1/models':
				if (method === 'GET') {
					await whenReady();
					if (!models.length) await refreshModels();
					return json(modelsList());
				}
				if (method === 'DELETE') return err('Para borrar modelos descargados usa «Mis descargas» en la barra lateral.', 400, 'invalid_request_error');
				return err('Las descargas se hacen al cargar el modelo (o desde el Catálogo de modelos).', 400, 'invalid_request_error');
			case '/models/load': {
				const b = await readBody();
				failed.delete(b.model);
				rpc('load', b.model).catch((e) => {
					failed.add(b.model);
					status(b.model, 'failed');
					window.__chatiaHost && window.__chatiaHost.toast && window.__chatiaHost.toast(e.message, 'error');
				});
				return json({ success: true });
			}
			case '/models/unload':
				rpc('unload').catch(() => {});
				return json({ success: true });
			case '/models/sse':
				return sseStream((c) => {
					sseClients.add(c);
					c.enqueue(enc.encode(': chat-ia\n\n'));
				}, signal);
			case '/tools':
				if (method === 'GET') return json(await rpc('tools').catch(() => []));
				{
					const b = await readBody();
					const r = await rpc('tool', { tool: b.tool, params: b.params });
					if (b.stream) {
						return sseStream((c) => {
							c.enqueue(enc.encode(`data: ${JSON.stringify({ chunk: r.plain_text_response || '' })}\n\n`));
							c.enqueue(enc.encode(`data: ${JSON.stringify(r.error ? { done: true, error: r.error } : { done: true })}\n\n`));
							c.close();
						});
					}
					return json(r);
				}
			case '/v1/chat/completions':
				return chatCompletion(await readBody(), signal);
			case '/v1/streams/lookup':
				return err('not found', 404, 'not_found_error');
			case '/slots':
				return json([{ id: 0, n_ctx: (models.find((m) => m.id === state.loaded) || {}).ctx || 4096, is_processing: state.status === 'generating' }]);
			case '/health':
				return json({ status: 'ok' });
			case '/tokenize': {
				const b = await readBody();
				const n = Math.ceil(String(b.content || '').length / 3.5);
				return json({ tokens: Array.from({ length: n }, (_, i) => i) });
			}
			case '/cors-proxy':
				return err('El proxy CORS no está disponible en el navegador.', 501);
			default:
				if (p.startsWith('/tools/tasks')) return err('not found', 404);
				if (p === '/v1/audio/transcriptions' || p === '/v1/realtime') return err('Para hablar usa «Modo voz» de la barra lateral.', 501);
				return null;
		}
	}

	const API = /^\/(props|models(\/(load|unload|sse))?|v1\/(models|chat\/completions|streams\/lookup|audio\/transcriptions|realtime)|tools(\/.*)?|slots|health|tokenize|cors-proxy)\/?$/;

	window.fetch = function (input, init) {
		try {
			const req = input instanceof Request ? input : null;
			const url = new URL(req ? req.url : String(input), location.href);
			if (url.origin === location.origin && url.pathname.startsWith(BASE.pathname)) {
				const rel = '/' + url.pathname.slice(BASE.pathname.length);
				if (API.test(rel)) {
					const method = ((init && init.method) || (req && req.method) || 'GET').toUpperCase();
					if (req && !init) init = { method, body: req.body, signal: req.signal };
					return handle(url, init, method).then((r) => r || realFetch(input, init));
				}
			}
		} catch (e) {
			/* no es nuestra: sigue */
		}
		return realFetch(input, init);
	};
})();
