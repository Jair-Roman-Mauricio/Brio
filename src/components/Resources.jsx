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

export function Resources({ close }) {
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
  return (
    <Modal close={close}>
      <section className="downloads stack">
        <h2>Descargas</h2>
        <p className="device">
          <Monitor />
          {status ? status.os + " · " + status.arch : "Comprobando tu equipo…"}
        </p>
        <p>
          Estos recursos procesan archivos en tu equipo. Para crear ejercicios
          con IA se usa tu proveedor y tu clave.
        </p>
        {status && (
          <div className="resourceRows">
            <ResourceRow
              icon={<FileText />}
              name="Documentos"
              detail="PDF con texto, Word, Excel y PowerPoint"
              ready
            />
            {status.items.map((item) => {
              const voice = item.id === "voice",
                busy = job?.id === item.id;
              const name = voice ? "Audio y video" : "Lectura de imágenes";
              const detail = voice
                ? "Whisper · Transcripción multilingüe"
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
            : status?.items.every((i) => i.ready)
              ? "Todo listo para importar."
              : "Solo necesitas descargar los recursos de los formatos que uses."}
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
