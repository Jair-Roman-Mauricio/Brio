import React, { useState, useEffect } from "react";
import {
  Check,
  Download,
  ScanText,
  AudioLines,
  Monitor,
  FileText,
} from "lucide-react";
import { Modal } from "./Controls";

const api = window.brio;
const mb = (n) =>
  (n / 1e6).toLocaleString("es", { maximumFractionDigits: 1 }) + " MB";

export function Resources({ close, speech = false, onReady }) {
  const [status, setStatus] = useState(null),
    [job, setJob] = useState(null),
    [error, setError] = useState("");
  async function inspect() {
    try {
      const data = await api.resourceStatus();
      setStatus(data);
      setJob(data.active);
    } catch {
      setError("No se pudieron verificar los recursos del equipo.");
    }
  }
  useEffect(() => {
    inspect();
    return api.onResourceProgress((p) => {
      setJob(p);
      if (!p) inspect();
    });
  }, []);
  async function install(item) {
    setError("");
    setJob({ id: item.id, loaded: 0, total: item.bytes });
    try {
      await api.resourceInstall(item.id);
    } catch (e) {
      setError(e.message.split("Error: ").pop());
    } finally {
      await inspect();
    }
  }
  const ready = status?.items.some((i) => i.id !== "ocr" && i.ready);
  const limited = status && (status.ramGiB < 8 || status.cores < 4);
  return (
    <Modal close={close}>
      <section className="downloads stack">
        <h2>{speech ? "Descargas de voz" : "Descargas"}</h2>
        <p className="device">
          <Monitor />
          {status
            ? status.os +
              " · " +
              status.arch +
              " · " +
              status.ramGiB +
              " GB de RAM"
            : "Comprobando tu equipo…"}
        </p>
        {speech && (
          <p>
            {ready
              ? "Ya puedes usar la voz."
              : "Elige un modelo para transcribir tu explicación."}
          </p>
        )}
        <div className="tip performance">
          <strong>
            {limited ? "Te recomendamos escribir" : "Antes de descargar"}
          </strong>
          <p>
            La voz exige más memoria y procesador. Si tu equipo es lento, puedes
            seguir escribiendo sin descargar nada.
          </p>
        </div>
        {speech && (
          <div className="row wrap">
            <button className={ready ? "link" : "primary"} onClick={close}>
              Seguir escribiendo
            </button>
            {ready && (
              <button className="primary" onClick={onReady}>
                Volver al micrófono
              </button>
            )}
          </div>
        )}
        {status && (
          <div className="resourceRows">
            {!speech && (
              <ResourceRow
                icon={<FileText />}
                name="Documentos"
                detail="PDF con texto, Word, Excel y PowerPoint"
                ready
              />
            )}
            {status.items
              .filter((item) => !speech || item.id !== "ocr")
              .map((item) => {
                const voice = item.id !== "ocr",
                  busy = job?.id === item.id;
                const name =
                  item.id === "turbo"
                    ? "Voz · Alta precisión"
                    : voice
                      ? speech
                        ? "Voz · Ligero"
                        : "Audio y video"
                      : "Lectura de imágenes";
                const detail = voice
                  ? item.id === "turbo"
                    ? "Whisper Large v3 Turbo · Para autoexplicaciones. Consume más recursos."
                    : "Whisper Small · Para el micrófono, audios y videos. Menor consumo."
                  : status.vision
                    ? "Apple Vision · Incluido en macOS"
                    : "Tesseract · Español e inglés";
                return (
                  <ResourceRow
                    key={item.id}
                    icon={voice ? <AudioLines /> : <ScanText />}
                    name={name}
                    detail={detail}
                    ready={item.ready}
                  >
                    {!item.ready &&
                      (busy ? (
                        <div className="resourceProgress">
                          <progress
                            max={job.total}
                            value={job.loaded}
                            aria-label={"Descargando " + name}
                          />
                          <div className="between">
                            <small>
                              {job.loaded === job.total
                                ? "Verificando…"
                                : mb(job.loaded) + " de " + mb(job.total)}
                            </small>
                            <button
                              type="button"
                              className="link"
                              onClick={() => api.resourceCancel()}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="chip glass"
                          disabled={!!job}
                          onClick={() => install(item)}
                        >
                          <Download />
                          Descargar · {mb(item.bytes)}
                        </button>
                      ))}
                  </ResourceRow>
                );
              })}
          </div>
        )}
        {error && <small role="alert">{error}</small>}
        <small role="status">
          {job
            ? "Puedes cerrar esta ventana. La descarga continuará mientras Brío esté abierto."
            : "La transcripción se hace en tu equipo. Para evaluar con IA se usa tu clave de API."}
        </small>
      </section>
    </Modal>
  );
}
function ResourceRow({ icon, name, detail, ready, children }) {
  return (
    <div className="resource">
      <span>{icon}</span>
      <div>
        <div className="between">
          <strong>{name}</strong>
          {ready && (
            <small className="installed">
              <Check />
              Listo
            </small>
          )}
        </div>
        <small>{detail}</small>
        {children}
      </div>
    </div>
  );
}
