<div align="center">
  <img src="public/bri.webp" width="138" alt="Bri, la capibara de Brío con una mandarina en la cabeza">
  <h1>Brío</h1>
  <p><strong>Estudia el concepto sin memorizar la pregunta.</strong></p>
  <p>Convierte tus apuntes, PDF y clases grabadas en mazos que cambian cada tres rondas.</p>
  <img src="docs/images/stack.svg" width="657" alt="Electron · React · Node.js · Vite · FFmpeg · Blender">
  <p><a href="#primeros-pasos">Primeros pasos</a> · <a href="docs/guia.md">Guía de estudio</a> · <a href="docs/arquitectura.md">Arquitectura</a> · <a href="https://github.com/Jair-Roman-Mauricio/Brio/actions/workflows/desktop.yml">Compilaciones</a></p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/night.webp">
  <img width="100%" src="docs/images/desktop.webp" alt="Inicio de Brío con el importador de material, los mazos recientes y el selector de métodos">
</picture>

## Una sesión en Brío

Imagina que repasas inglés y ya sabes que la tercera opción es la correcta antes de leer la pregunta. Brío guarda los conceptos que te cuestan y pide al proveedor de IA que cambie el contexto y los ejemplos. Tras la tercera ronda completa genera una versión nueva. También puedes renovarla antes.

1. **Importa y revisa.** Arrastra documentos, imágenes, audio o video. Amplía el editor para corregir el texto antes de enviarlo.
2. **Elige cómo estudiar.** Entre diez métodos, Brío recomienda algunos según el área y el objetivo. Puedes predecir la salida de un programa, reconstruir un tema de memoria con *blurting* o practicar inglés en contexto.
3. **Recibe una explicación.** Cada ejercicio tiene consigna, pista y solución. Puedes pedir otra explicación, pausar la sesión y consultar tus próximos repasos.
4. **Prueba Desafío.** Combina varios mazos y resuelve todas las preguntas con cinco vidas compartidas. Los fallos regresan al final. En idiomas puedes elegir las indicaciones en español o inglés.

| Ruta de estudio | Sesión con pistas |
| --- | --- |
| [![Ruta por conceptos](docs/images/path.webp)](docs/images/path.webp) | [![Pregunta de inglés](docs/images/quiz.webp)](docs/images/quiz.webp) |
| **Desafío con varios mazos** | **Cinco vidas compartidas** |
| [![Elegir mazos](docs/images/challenge.webp)](docs/images/challenge.webp) | [![Ejercicio del desafío](docs/images/challenge-quiz.webp)](docs/images/challenge-quiz.webp) |
| **Lectura de clases grabadas** | **Recursos del equipo** |
| [![Transcripción y capturas](docs/images/multimedia.webp)](docs/images/multimedia.webp) | [![Descarga de Whisper](docs/images/downloads.webp)](docs/images/downloads.webp) |

## Primeros pasos

**Para probar la app**, abre [las compilaciones de escritorio](https://github.com/Jair-Roman-Mauricio/Brio/actions/workflows/desktop.yml), elige una ejecución exitosa y descarga el artefacto de tu sistema con una cuenta de GitHub. Extrae el paquete completo antes de abrir Brio. Son versiones de prueba. La compilación de macOS tiene firma local y carece de notarización de Apple. Los artefactos caducan a los 14 días.

**Para ejecutar el código**, utiliza Node.js 24 y npm en macOS, Windows o Linux.

```sh
git clone https://github.com/Jair-Roman-Mauricio/Brio.git
cd Brio
npm ci
npm start
```

En el primer inicio puedes **explorar sin clave** con cinco mazos de inglés. Para generar ejercicios o evaluar respuestas abiertas, configura tu propia clave en **Ajustes de IA**. Hay perfiles de OpenAI, DeepSeek, Anthropic, Gemini, Groq, Mistral, OpenRouter y una opción compatible con Chat Completions. El proveedor puede cobrar por uso.

## Qué se queda en tu equipo

| Proceso | Dónde se ejecuta |
| --- | --- |
| Leer PDF, DOCX, PPTX, XLSX y texto | En el equipo, con los lectores incluidos |
| Reconocer imágenes y páginas escaneadas | Apple Vision cuando está disponible o Tesseract con español e inglés |
| Transcribir audio y obtener fotogramas | FFmpeg, FFprobe y Whisper en el equipo |
| Generar ejercicios, traducir indicaciones de mazos propios, explicar y corregir con IA | En la API que elijas, con el texto necesario para la tarea |
| Guardar mazos, capturas e historial | En la carpeta de datos de la aplicación |

**[Autoexplicación oral](docs/guia.md#autoexplicación-oral)** permite responder por escrito o con el micrófono. Revisa la transcripción local, las posibles muletillas y las pausas antes de pedir a tu IA que evalúe el contenido y la claridad. Puedes seguir escribiendo sin descargar modelos.

**Descargas** detecta el sistema, la arquitectura y los recursos de Brío. Si faltan, permite obtener los datos de lectura o transcripción desde la app. Los documentos originales permanecen en el equipo. Revisa el [texto extraído en el editor](docs/images/editor.webp) antes de generar. La biblioteca local se guarda sin cifrar.

## Desarrollo

| Comando | Resultado |
| --- | --- |
| `npm test` | Valida las reglas de estudio y la gestión de descargas |
| `node tests/native.cjs` | Comprueba las dependencias multimedia de la plataforma |
| `npm run test:stress` | Comprueba la pausa, los diez métodos, 1 000 mazos y pantallas estrechas con zoom de hasta 200 % |
| `npm run test:ui` | Ejecuta Electron con Playwright, un perfil temporal y una API simulada |
| `npm run pack` | Genera la aplicación para el sistema y la arquitectura actuales en `release/` |

La [guía técnica](docs/arquitectura.md) explica los procesos, los límites de importación, el almacenamiento y la matriz de compilación. La [guía de estudio](docs/guia.md) reúne los métodos, las referencias pedagógicas y las opciones de privacidad.

<sub>Personaje y relieves modelados en Blender. Iconos de tecnologías de <a href="https://simpleicons.org/">Simple Icons</a>. Consulta los <a href="docs/arquitectura.md#dependencias-y-créditos">créditos técnicos</a>.</sub>
