# Chat IA local

Un chat con inteligencia artificial que funciona **entero en tu navegador**: sin servidores, sin cuentas y sin enviar tus conversaciones a nadie. Es un solo archivo, `index.html`, pensado para un Chromebook de 4 GB pero válido en cualquier ordenador con Chrome o Edge.

**Úsalo aquí:** https://drac311.github.io/chat-ai/ (cuando GitHub Pages esté activado)

## Qué hace

- **Dos motores:** WebLLM (rápido, usa la GPU con WebGPU) y llama.cpp en el navegador (wllama), que carga cualquier modelo GGUF y funciona también sin GPU.
- **Más de 160 modelos** con buscador por palabras clave y filtros por tamaño, motor y especialidad. También puedes pegar cualquier GGUF de Hugging Face.
- **Modelos de tu equipo:** detecta Ollama, LM Studio, llama-server, Jan, KoboldCpp, vLLM, GPT4All… y los archivos `.gguf` o la carpeta de modelos de Ollama, aunque los programas estén cerrados.
- **Modo de voz** tipo «bola»: por defecto usa **LFM3-Audio 2B**, que escucha y habla él mismo. Alternativas: Whisper local, reconocimiento de Chrome y voces neuronales Piper.
- **Memoria en forma de grafo**, con una vista de árbol que crece y se puede podar. Opcionalmente recuerda entre conversaciones.
- **Lista de tareas por voz** que luego cumple un modelo más grande.
- **Modo agente** con herramientas: buscar en internet, un navegador de lectura y una carpeta de tu ordenador para leer, crear y editar archivos, siempre con tu permiso.
- **Comandos «/»** y skills propios, todos con interruptores.
- Estadísticas (tok/s, tokens), contexto ajustable, parar, editar y regenerar.

## Privacidad

Los modelos se descargan una vez y se guardan en tu navegador. Todo se ejecuta en tu equipo. Hay tres excepciones, solo si tú las activas:

- el reconocimiento de voz de Chrome, que envía el audio a Google;
- las herramientas de internet del agente;
- la conexión con programas como Ollama, que también corren en tu equipo.

## Notas

- Necesita Chrome o Edge recientes. WebGPU es necesario para los modelos WebLLM, no para los GGUF.
- Para usar Ollama desde esta web, permite su origen: `OLLAMA_ORIGINS=https://drac311.github.io` (y reinicia Ollama). En LM Studio activa «Enable CORS».
