# Arquitectura de Brío

[Inicio](../README.md) · [Guía de uso](guia.md) · [Compilaciones](https://github.com/Jair-Roman-Mauricio/Brio/actions/workflows/desktop.yml)

Brío se ejecuta en Electron. React controla las vistas, el motor de estudio administra cada ronda y el proceso principal mantiene los archivos y las credenciales. Se puede abrir la aplicación sin iniciar un servidor propio.

```mermaid
flowchart LR
  A[React y componentes] --> B[Motor de estudio]
  A --> C[PDF.js y Office]
  A --> D[Puente de Electron]
  C -->|OCR de páginas escaneadas| D
  B -->|Generación y evaluación| D
  D --> E[Proceso principal]
  E --> F[Biblioteca local]
  E --> G[Audio, video y OCR]
  E --> H[Adaptadores de proveedores]
  E --> I[Gestor de descargas]
  H -->|Texto y clave| J[API elegida]
  I -->|Datos de reconocimiento| K[Hugging Face y Tesseract]
```

## Responsabilidades

| Módulo | Responsabilidad y límite |
| --- | --- |
| [main.cjs](../main.cjs) | Crea la ventana, valida el origen de cada llamada IPC y coordina la cancelación de tareas. |
| [preload.cjs](../preload.cjs) | Expone una lista de operaciones concretas en `window.brio`. La interfaz recibe el estado del proveedor sin la clave guardada. |
| [desktop/providers.cjs](../desktop/providers.cjs) | Gestiona claves, catálogo y peticiones. Utiliza Messages para Anthropic y Chat Completions para los demás proveedores. |
| [desktop/storage.cjs](../desktop/storage.cjs) | Guarda la biblioteca y las capturas en archivos separados. Escribe en un archivo temporal y después lo renombra. |
| [desktop/resources.cjs](../desktop/resources.cjs) | Identifica plataforma y arquitectura, reconoce recursos integrados y verifica los archivos descargados. |
| [src/components/Voice.jsx](../src/components/Voice.jsx) | Solicita solo audio, detiene la captura al salir y convierte Opus a PCM mono de 16 kHz en memoria. |
| [desktop/voice.cjs](../desktop/voice.cjs) | Valida muestras, modelo e idioma. Mide silencios internos y ejecuta Whisper local con cancelación. |
| [src/speech.mjs](../src/speech.mjs) | Extrae indicios lingüísticos del texto revisado. La rúbrica de Autoexplicación separa contenido y fluidez. |
| [desktop/media.cjs](../desktop/media.cjs) | Inspecciona las pistas, separa audio, transcribe, extrae fotogramas y coordina OCR. Elimina el directorio temporal al terminar. |
| [src/import.js](../src/import.js) y [office.js](../src/office.js) | Leen documentos locales, resuelven archivos Office y rasterizan las páginas de PDF sin capa de texto. |
| [src/route.mjs](../src/route.mjs) | Segmenta el texto, verifica la cobertura de los bloques, distribuye los ejercicios por objetivo y organiza el orden de la sesión. |
| [src/feedback.mjs](../src/feedback.mjs) | Valida los motivos y las correcciones. Traduce el análisis por separado y conserva el resultado original sin volver a evaluar. |
| [src/engine.mjs](../src/engine.mjs) | Define métodos, recomendaciones, validación de preguntas, evaluación y calendario de repaso. |
| [src/challenge.mjs](../src/challenge.mjs) | Gestiona la cola de ejercicios, las cinco vidas y el resultado en memoria. Los fallos vuelven al final y cada veredicto se contabiliza una sola vez. |
| [src/instructions.mjs](../src/instructions.mjs) | Selecciona idioma por mazo y valida la traducción de indicaciones antes de guardarla. Las respuestas y opciones se conservan. |
| [src/app.jsx](../src/app.jsx) y [componentes](../src/components) | Coordinan navegación, formularios, editor, descarga, tarjetas y sesiones. |
| [scripts/pack.mjs](../scripts/pack.mjs) | Prepara los recursos y las dependencias de ejecución nativas para el sistema de compilación. |

## Ciclo de estudio

Al crear un mazo, el motor combina material, área, método y objetivo. Valida que el proveedor entregue suficientes ejercicios, que los campos estén completos y que las opciones contengan la solución. Usa coincidencias de palabras para detectar repeticiones. No detecta todas las equivalencias semánticas.

La sesión guarda el orden de las fichas, las respuestas confirmadas y un borrador pendiente con la respuesta, la pista, el modo ficha y la corrección. Se agrupan las pulsaciones durante 250 ms y se escribe al pausar. Al avanzar se limpia el borrador. Desafío conserva su propio estado en memoria. Al completar tres rondas, la siguiente versión conserva el historial y prioriza los temas fallados. Si falla la API, la aplicación conserva la versión anterior y ofrece reintentar. Los cinco mazos de demostración tienen variantes preparadas de antemano.

## Recursos del dispositivo

El gestor busca los archivos en los recursos de la aplicación y en `userData/models`. No examina carpetas personales externas. El botón **Descargar** solo acepta identificadores del manifiesto incluido. Cada descarga se escribe en un archivo parcial. El tamaño y el SHA-256 deben coincidir antes de activarlo. Cancelar limpia el archivo parcial. No requiere permisos de administrador.

| Función | Recurso | Comportamiento |
| --- | --- | --- |
| Documentos | PDF.js y lectores Office | Se incluye en el paquete. DOC, ODT y RTF usan textutil en macOS. |
| OCR | Apple Vision o Tesseract | Si está compilado el lector de Vision se utiliza en macOS. En otro caso se ofrecen los datos español e inglés de Tesseract. |
| Autoexplicación oral | Micrófono, Web Audio y whisper.cpp | Small o Large v3 Turbo Q5 opcional de 574 MB. La app registra como máximo cinco minutos por toma. |
| Audio y video | FFmpeg, FFprobe y whisper.cpp | El paquete incluye los motores. La primera descarga de Whisper Small cuantizado ocupa 190 MB. |
| Generación y tutor | Proveedor con clave API | La aplicación carece de un modelo generativo integrado. |

Los documentos e imágenes se limitan a 25 MB por archivo y los PDF a 150 páginas. El audio y video pueden durar hasta cuatro horas. Se seleccionan hasta 24 capturas distribuidas en el tiempo. El texto enviado para generar tiene un límite de 60 000 caracteres. Consulta los [formatos y límites](guia.md).

## Privacidad y extensiones

- La ventana usa aislamiento de contexto, sandbox y una política de contenido local. El proceso principal rechaza nuevas ventanas, navegación externa y solicitudes de permisos web.
- La conexión se guarda con Electron safeStorage cuando se solicita. Si Linux solo ofrece almacenamiento básico en texto, la app exige usar una sesión temporal. La biblioteca y las capturas no están cifradas.
- La lista de modelos consulta al proveedor actual, filtra resultados de texto y muestra hasta cinco. Los que tienen fecha se ordenan de más reciente a más antiguo. Los restantes conservan el orden recibido. Una clave guardada solo se reutiliza con el mismo proveedor y URL base.
- Para añadir un método, modifica `methods`, `areas` y las reglas de evaluación en el motor. Añade una prueba de generación válida y otra de rechazo. Para añadir un recurso, fija versión, tamaño y huella en el manifiesto y actualiza la pantalla de descargas.

## Comprobación y distribución

Con Node.js 24, ejecuta `npm ci`, `npm test` y `node tests/native.cjs`. Para iniciar la interfaz, ejecuta `npm start`. En macOS, si tienes Swift y deseas activar Vision, ejecuta `swiftc -O native/recognize.swift -o resources/recognize` antes de empaquetar.

- `npm run test:stress` verifica los diez métodos en un perfil vacío, carga una biblioteca sintética de mil mazos y mide la interfaz en seis tamaños y niveles de zoom. Guarda en `test-results/stress-*/` el informe JSON y las capturas.
- `npm run test:ui` usa un perfil separado, una API de prueba en localhost y el material de `tests/ejemplo.txt`. Guarda las capturas en `test-results/`. No utiliza la conexión de tu sesión personal.
- `BRIO_DOWNLOAD_TEST=1` activa la prueba de descarga con acceso a internet. `BRIO_FIXTURES` admite una carpeta opcional de archivos multimedia de prueba. El flujo principal es independiente de esos archivos.
- `npm run pack` genera el paquete de la plataforma actual. No mezcles binarios de plataformas diferentes. El [flujo de integración](../.github/workflows/desktop.yml) instala dependencias, ejecuta las pruebas unitarias, comprueba los módulos nativos y empaqueta para cada sistema. La prueba interactiva con Playwright se ejecuta por separado.
- Los paquetes de GitHub son de prueba y conservan las dependencias nativas de su sistema. El paquete de macOS se firma localmente. No se incluye una identidad de firma de distribución.

## Dependencias y créditos

- [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vite.dev/), [Playwright](https://playwright.dev/), [Lucide](https://lucide.dev/) y [Nunito](https://fontsource.org/fonts/nunito).
- [PDF.js](https://github.com/mozilla/pdf.js), [fflate](https://github.com/101arrowz/fflate), [FFmpeg](https://ffmpeg.org/), [whisper.node](https://github.com/mybigday/whisper.node), [Whisper](https://huggingface.co/ggerganov/whisper.cpp), [Tesseract.js](https://github.com/naptha/tesseract.js) y [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast).
- Las licencias de Whisper se encuentran en [resources](../resources). Las bibliotecas y binarios de terceros conservan sus propias licencias. Los iconos tecnológicos proceden de [Simple Icons](https://simpleicons.org/).
- Los scripts de [art](../art) generan el personaje, la medalla y los relieves 3D en Blender. La aplicación ya incluye los renders optimizados de [public](../public).
