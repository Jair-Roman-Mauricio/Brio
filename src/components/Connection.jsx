import React, { useState as use, useRef } from "react";
import { ArrowRight, RefreshCw, Download } from "lucide-react";
import { Mark } from "../icons";
import { Modal, Dropdown, Select, Pet } from "./Controls";
import { Resources } from "./Resources";
const api = window.brio;
const errorText = (e) => e.message.split("Error: ").pop();
export function Setup({ status, done, first, close, onCatalog }) {
  const [downloads, openDownloads] = use(false);
  const [p, P] = use(status.settings?.provider || "OpenAI"),
    [model, M] = use(status.settings?.model || status.presets[p][1]),
    [base, B] = use(status.settings?.base || ""),
    [key, K] = use(""),
    [remember, R] = use(status.settings?.remember ?? true),
    [err, E] = use(""),
    [remote, Remote] = use(status.catalog ?? null),
    [loading, Loading] = use(false),
    [info, Info] = use(""),
    [manual, Manual] = use(
      !model || (remote && !remote.items.some((item) => item.id === model)),
    );
  const current = useRef(0);
  const custom = p === "Compatible con OpenAI";
  const reuse =
    p === status.settings?.provider &&
    (!custom || base.trim().replace(/\/+$/, "") === status.settings.base);
  const choices =
    remote?.items ??
    [
      ...new Set(
        [
          ...status.presets[p].slice(1),
          reuse && status.settings.model,
          !manual && model,
        ].filter(Boolean),
      ),
    ].map((id) => ({ id, name: id }));
  function catalogInfo({ total, dated, checked }) {
    const hour = new Date(checked).toLocaleTimeString("es-ES");
    if (!total)
      return (
        "Consulta de las " +
        hour +
        " · Sin modelos de texto. Puedes indicar un modelo manualmente."
      );
    const count =
      total === 1 ? "1 modelo de texto" : total + " modelos de texto";
    const detail = !dated
      ? total > 5
        ? "Primeros 5 en el orden del proveedor, sin fechas."
        : "El proveedor no incluye fechas."
      : dated < total
        ? "Primero los que tienen fecha, del más nuevo al más antiguo."
        : total > 5
          ? "Se muestran los 5 más recientes."
          : total > 1
            ? "Del más nuevo al más antiguo."
            : "";
    return hour + " · " + count + ". " + detail;
  }
  function resetList() {
    current.current++;
    Remote(null);
    Loading(false);
    Info("");
    E("");
  }
  async function refresh() {
    const token = ++current.current;
    Loading(true);
    Info("");
    E("");
    try {
      const result = await api.models({ provider: p, base, key });
      if (token !== current.current) return;
      Remote(result);
      if (reuse && !key) onCatalog(result);
      if (!model && result.items.length) {
        M(result.items[0].id);
        Manual(false);
      } else {
        Manual(!result.items.some((item) => item.id === model));
      }
    } catch (e) {
      if (token === current.current) Info(errorText(e));
    } finally {
      if (token === current.current) Loading(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    try {
      const next = await api.configure({
        provider: p,
        model,
        base,
        key,
        remember,
      });
      done({ ...next, catalog: remote });
    } catch (e) {
      E(errorText(e));
    }
  }
  return (
    <Modal close={first ? null : close}>
      <form onSubmit={submit} className="stack connection">
        {first ? <Pet /> : <Mark name="settings" />}
        <h2>{first ? "Bienvenido a Brío" : "Conexión de IA"}</h2>
        <p>
          {status.settings
            ? "Configurado con " +
              status.settings.provider +
              " · " +
              status.settings.model +
              ". Cambia tu configuración aquí."
            : "Usa tu propia clave para crear ejercicios y corregir respuestas abiertas."}
        </p>
        <Select
          label="Proveedor"
          values={Object.keys(status.presets)}
          value={p}
          change={(x) => {
            P(x);
            const saved =
              x === status.settings?.provider ? status.settings : null;
            const selected = saved?.model || status.presets[x][1];
            M(selected);
            const cached = saved && status.catalog;
            Manual(
              !selected ||
                (cached && !cached.items.some((item) => item.id === selected)),
            );
            K("");
            B(saved?.base || "");
            resetList();
            if (cached) Remote(cached);
          }}
        />
        {custom && (
          <label>
            URL base con versión
            <input
              required
              type="url"
              placeholder="https://tu-proveedor.com/v1"
              value={base}
              onChange={(e) => {
                B(e.target.value);
                K("");
                resetList();
              }}
            />
          </label>
        )}

        <label>
          Clave API
          <input
            required={!reuse}
            type="password"
            autoComplete="off"
            placeholder={reuse ? "Usar clave actual" : "Pega tu clave aquí"}
            value={key}
            onChange={(e) => {
              K(e.target.value);
              resetList();
            }}
          />
        </label>
        <div className="model-picker">
          <div className="between">
            <label htmlFor="modelo">Modelo</label>
            <button
              className="link"
              type="button"
              onClick={refresh}
              disabled={loading}
            >
              <RefreshCw />
              {loading ? "Consultando…" : "Actualizar lista"}
            </button>
          </div>
          <Dropdown
            id="modelo"
            value={manual ? "" : model}
            onChange={(e) => {
              M(e.target.value);
              Manual(!e.target.value);
              E("");
            }}
          >
            {choices.map(({ id, name }) => (
              <option value={id} key={id} title={id}>
                {name === id ? id : name + " · " + id}
              </option>
            ))}
            <option value="">Otro modelo…</option>
          </Dropdown>
          {manual && (
            <input
              aria-label="Identificador del modelo"
              maxLength={150}
              required
              value={model}
              onChange={(e) => M(e.target.value)}
              placeholder="Identificador del modelo"
            />
          )}
          <small role="status">
            {loading
              ? "Consultando el catálogo de " + p + "…"
              : info
                ? info + (remote ? " Se mantiene la lista anterior." : "")
                : remote
                  ? catalogInfo(remote)
                  : ""}
          </small>
        </div>
        <label className="row">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => R(e.target.checked)}
          />
          Recordar en este equipo
        </label>

        <small>
          Tu proveedor recibirá los apuntes y las respuestas que envíes para
          generar o corregir. Puede cobrar por uso.
        </small>
        {err && <p role="alert">{err}</p>}
        <button className="primary">
          {first ? "Entrar a Brío" : "Guardar conexión"}
          <ArrowRight />
        </button>
        {first ? (
          <button
            type="button"
            className="link center"
            onClick={() => done(status)}
          >
            Explorar sin clave
          </button>
        ) : (
          status.settings && (
            <button
              type="button"
              className="danger"
              onClick={async () => done(await api.remove())}
            >
              Olvidar conexión
            </button>
          )
        )}
        <button
          type="button"
          className="link center"
          onClick={() => openDownloads(true)}
        >
          <Download />
          Descargas para importar archivos
        </button>
      </form>
      {downloads && <Resources close={() => openDownloads(false)} />}
    </Modal>
  );
}
