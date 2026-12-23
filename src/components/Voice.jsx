import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  RotateCcw,
  Check,
  Download,
  AudioLines,
} from "lucide-react";
import { Modal, Dropdown } from "./Controls";
import { Resources } from "./Resources";
import { speechEvidence } from "../speech.mjs";

const api = window.brio;
const time = (n) =>
  [Math.floor(n / 60), Math.floor(n % 60)]
    .map((i) => String(i).padStart(2, "0"))
    .join(":");
const readable = (e) =>
  ({
    NotAllowedError:
      "Sin permiso de micrófono. Activa el acceso de Brío en la privacidad del sistema y vuelve a intentarlo.",
    NotFoundError:
      "No encontramos un micrófono. Conecta uno o sigue escribiendo.",
    NotReadableError: "El micrófono está ocupado o no está disponible.",
    EncodingError: "No se pudo leer la grabación. Vuelve a grabar.",
  })[e.name] || e.message.split("Error: ").pop();
const stopStream = (stream) => stream?.getTracks().forEach((t) => t.stop());

export function VoiceButton({ onAccept, english, connected, draft, question }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="chip glass speak"
        onClick={() => setOpen(true)}
      >
        <Mic /> Responder con voz
      </button>
      {open && (
        <VoiceDialog
          {...{ onAccept, english, connected, draft, question }}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function VoiceDialog({ onAccept, close, english, connected, draft, question }) {
  const [phase, setPhase] = useState("loading");
  const [models, setModels] = useState([]);
  const [model, setModel] = useState("voice");
  const [lang, setLang] = useState(english ? "en" : "es");
  const [elapsed, setElapsed] = useState(0);
  const [text, setText] = useState("");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [audio, setAudio] = useState("");
  const state = useRef({}),
    player = useRef(null);
  const evidence = stats && speechEvidence(text, stats);
  async function inspect() {
    const active = state.current;
    setPhase("loading");
    try {
      const status = await api.resourceStatus();
      if (active.closed) return;
      const ids = status.items
        .filter((i) => i.id !== "ocr" && i.ready)
        .map((i) => i.id);
      setModels(ids);
      setModel(ids.includes("turbo") ? "turbo" : "voice");
      setPhase(ids.length ? "ready" : "downloads");
    } catch {
      setPhase("downloads");
    }
  }
  useEffect(() => {
    const active = state.current;
    inspect();
    return () => {
      active.closed = true;
      clearInterval(active.timer);
      if (active.recorder) {
        active.recorder.onstop = null;
        if (active.recorder.state !== "inactive") active.recorder.stop();
      }
      stopStream(active.stream);
      if (active.transcribing) void api.cancelVoice();
      if (active.url) URL.revokeObjectURL(active.url);
    };
  }, []);
  function freeAudio() {
    const a = state.current;
    if (a.url) URL.revokeObjectURL(a.url);
    a.url = null;
    a.blob = null;
    setAudio("");
  }
  async function convert() {
    const a = state.current;
    setPhase("processing");
    setError("");
    try {
      const bytes = await a.blob.arrayBuffer();
      if (a.closed) return;
      const ctx = new OfflineAudioContext(1, 1, 16000);
      const decoded = await ctx.decodeAudioData(bytes);
      if (a.closed) return;
      a.transcribing = true;
      const { text, ...result } = await api.transcribeVoice(
        decoded.getChannelData(0),
        model,
        lang,
      );
      if (a.closed) return;
      setStats(result);
      setText(text);
      setPhase("review");
    } catch (e) {
      if (a.closed) return;
      setError(readable(e));
      setPhase("retry");
    } finally {
      a.transcribing = false;
    }
  }
  async function begin() {
    const a = state.current;
    setPhase("request");
    setError("");
    setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          noiseSuppression: true,
          echoCancellation: true,
        },
        video: false,
      });
      if (a.closed) return stopStream(stream);
      a.stream = stream;
      const r = new MediaRecorder(stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 96000,
      });
      const chunks = [];
      a.recorder = r;
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        clearInterval(a.timer);
        stopStream(stream);
        if (a.closed) return;
        a.stream = a.recorder = null;
        a.blob = new Blob(chunks, { type: r.mimeType });
        a.url = URL.createObjectURL(a.blob);
        setAudio(a.url);
        convert();
      };
      r.onerror = () => {
        r.onstop = null;
        clearInterval(a.timer);
        stopStream(stream);
        setError("Se interrumpió la grabación. Vuelve a intentarlo.");
        setPhase("ready");
      };
      r.start(1000);
      const start = performance.now();
      a.timer = setInterval(() => {
        const seconds = Math.floor((performance.now() - start) / 1000);
        setElapsed(seconds);
        if (seconds >= 300) stop();
      }, 200);
      setPhase("record");
    } catch (e) {
      stopStream(a.stream);
      if (!a.closed) {
        setError(readable(e));
        setPhase("ready");
      }
    }
  }
  function stop() {
    const a = state.current;
    clearInterval(a.timer);
    if (a.recorder?.state === "recording") a.recorder.stop();
    stopStream(a.stream);
    setPhase("processing");
  }
  function retry() {
    freeAudio();
    setText("");
    setStats(null);
    setError("");
    setPhase("ready");
  }
  if (phase === "downloads")
    return <Resources speech close={close} onReady={inspect} />;
  const review = phase === "review";
  const ready = phase === "ready";
  const length =
    text.trim().length + (draft.trim() ? draft.trim().length + 2 : 0);
  return (
    <Modal close={close}>
      <section className="voiceBox stack">
        <h2>
          {review
            ? "Revisa tu explicación"
            : phase === "record"
              ? "Te escucho"
              : "Autoexplicación oral"}
        </h2>
        {phase === "loading" && (
          <p role="status">Comprobando modelos de voz…</p>
        )}
        {ready && (
          <>
            <p>
              Explica el tema con tus palabras y da un ejemplo. Dispones de
              cinco minutos.
            </p>
            <label>
              Modelo de voz
              <Dropdown
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                {models.includes("voice") && (
                  <option value="voice">Whisper Small · Ligero</option>
                )}
                {models.includes("turbo") && (
                  <option value="turbo">Whisper Large v3 Turbo</option>
                )}
              </Dropdown>
            </label>
            <div className="between wrap">
              <small>
                {model === "voice"
                  ? "Menor consumo"
                  : "Mayor precisión y consumo"}
              </small>
              <button className="link" onClick={() => setPhase("downloads")}>
                <Download />
                Descargas
              </button>
            </div>
            <label>
              Idioma al hablar
              <Dropdown value={lang} onChange={(e) => setLang(e.target.value)}>
                <option value="es">Español</option>
                <option value="en">English</option>
                <option value="auto">Detectar idioma</option>
              </Dropdown>
            </label>
            <small>
              El audio se procesa en tu equipo y se descarta al cerrar. Puedes
              revisar el texto antes de usarlo.
            </small>
            <button className="primary" onClick={begin}>
              <Mic />
              Empezar a grabar
            </button>
          </>
        )}
        {phase === "request" && (
          <p role="status">Esperando el permiso del micrófono…</p>
        )}
        {phase === "record" && (
          <>
            <p className="tip spokenQuestion">{question}</p>
            <div className="recordTime">
              <Mic />
              <strong>{time(elapsed)}</strong>
              <span>/ 05:00</span>
            </div>
            <p role="status">
              Grabando en este equipo. Al detener, Brío transcribirá tu
              explicación.
            </p>
            <button className="primary" onClick={stop}>
              <Square />
              Detener y transcribir
            </button>
          </>
        )}
        {phase === "processing" && (
          <div className="tip" role="status">
            Micrófono apagado. Transcribiendo en tu equipo…
          </div>
        )}
        {audio && (review || phase === "retry") && (
          <audio
            controls
            ref={player}
            src={audio}
            aria-label="Escuchar grabación"
          />
        )}
        {error && <small role="alert">{error}</small>}
        {phase === "retry" && (
          <button className="primary" onClick={convert}>
            Reintentar transcripción
          </button>
        )}
        {review && (
          <>
            <label>
              Transcripción
              <textarea
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <div className="voiceStats">
              <b>
                <AudioLines />
                Pausas de 1,5 s o más · {evidence.pauseCount}
              </b>
              {evidence.pauseCount > 0 && (
                <div className="row wrap">
                  {evidence.pauseCount > 12 && (
                    <small>Primeras 12 pausas</small>
                  )}
                  {evidence.pauses.map((p) => (
                    <button
                      key={p.start}
                      aria-label={"Escuchar cerca de " + time(p.start)}
                      className="link"
                      onClick={() => {
                        const el = player.current;
                        el.currentTime = Math.max(0, p.start - 2);
                        void el.play().catch(() => {});
                      }}
                    >
                      {time(p.start)} · {p.seconds.toLocaleString("es")} s
                    </button>
                  ))}
                </div>
              )}
              <small>
                Posibles muletillas ·{" "}
                {evidence.candidates
                  .map((x) => x.word + " × " + x.count)
                  .join(", ") || "Sin indicios en el texto"}
              </small>
            </div>
            <small>
              La transcripción puede omitir muletillas.{" "}
              {connected
                ? "Al comprobar, se envían al proveedor el texto y los datos de pausas, nunca el audio."
                : "Conecta tu IA para recibir comentarios sobre claridad y fluidez."}
            </small>
            {length > 8000 && (
              <small role="alert">
                Acorta el texto en {length - 8000} caracteres para continuar.
              </small>
            )}
            <button
              className="primary"
              disabled={!text.trim() || length > 8000}
              onClick={() => {
                onAccept(text.trim(), stats);
                close();
              }}
            >
              <Check />
              {draft.trim() ? "Añadir al borrador" : "Usar transcripción"}
            </button>
          </>
        )}
        {(review || phase === "retry") && (
          <button className="link" onClick={retry}>
            <RotateCcw />
            Volver a grabar
          </button>
        )}
        <button className="link" onClick={close}>
          {ready
            ? "Seguir escribiendo"
            : phase === "record"
              ? "Descartar grabación"
              : "Cancelar"}
        </button>
      </section>
    </Modal>
  );
}
