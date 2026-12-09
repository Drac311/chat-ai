# Chat IA · con la interfaz de Llama Chat

La interfaz es **Llama Chat**, la app de chat de llama.cpp (`ui/apps/chat` de ggml-org/llama.cpp). Por debajo funcionan todas las funciones de Chat IA, y todo se ejecuta en tu navegador o en tu equipo. No hace falta ningún servidor.

**Ábrelo aquí:** https://drac311.github.io/chat-ai/ (activa antes GitHub Pages: *Settings → Pages → Branch: main, carpeta / (root)*).

## Qué tiene

De Llama Chat:

- chat con streaming
- bloques de razonamiento
- editar y regenerar con ramas
- pestañas, búsqueda, importar y exportar
- adjuntos
- Markdown, código, KaTeX y Mermaid
- tema claro u oscuro
- se instala como app (PWA)
- atajos de teclado
- selector de modelos con carga y estado
- herramientas del navegador y servidores MCP

De Chat IA (en la barra lateral y con «/» en el mensaje):

- **Motores:**
  - WebLLM (GPU)
  - llama.cpp en WebAssembly (GGUF, con GPU o CPU)
  - los programas de tu equipo: Ollama, LM Studio, llama-server, Jan…
- **Más de 150 modelos** en el selector de Llama Chat, con los recomendados para tu equipo arriba. También tienes el catálogo con búsqueda.
- **Modelos de mi equipo:** detecta los que ya tienes descargados (Ollama, LM Studio, archivos .gguf) aunque esos programas estén cerrados.
- **Modo voz** con la bola. Oye con LFM3-Audio, Whisper o Chrome, y habla con LFM3-Audio, Piper o la voz del navegador.
- **Memoria en grafo:** se ve en árbol o en red, y puedes podar ramas. Puede recordar entre conversaciones.
- **Tareas:** las dictas por voz o las escribes, y un modelo más grande las hace en el chat.
- **Agente:** búsqueda web, navegador propio y carpeta de tu ordenador (crear, editar y subir archivos). Las herramientas salen en Llama Chat como herramientas del servidor y piden permiso antes de usarse.
- **Comandos y skills:** /voz, /memoria, /recuerda, /buscar, /web, /leer, /resumir, /traducir, /corregir… Se activan o desactivan con interruptores.
- **Mis descargas:** ve todo lo descargado y desinstala lo que quieras, o todo de una vez.
- Estadísticas de cada respuesta (tokens y tk/s), ventana de contexto con detección automática, y vigilancia de cargas atascadas.

La interfaz clásica de Chat IA sigue disponible en `chatia.html`.

## Cómo funciona

- `chatia-server.js` se carga antes que Llama Chat y hace de **llama-server virtual**: responde a `/props`, `/v1/models`, `/models/load`, `/models/sse`, `/v1/chat/completions` y `/tools` en el propio navegador.
- El trabajo lo hace `chatia.html` (los motores de siempre), que va en un marco oculto y se muestra encima solo cuando abres uno de sus paneles.
- Si en `config.json` pones `{ "server": "http://localhost:8080" }`, Llama Chat habla con tu llama-server real.

## Código fuente

En `fuente/`:

- `llama-chat.patch`: los cambios a Llama Chat. Son la extensión `chatia` (comandos «/» y el puente con la app) y los botones de la barra lateral.
- `embed.js` y `patch13.py`: el modo «dentro de Llama Chat» de Chat IA.
- `chatia-server.js`
- `build.sh`

Llama Chat es de ggml-org/llama.cpp (licencia MIT).
