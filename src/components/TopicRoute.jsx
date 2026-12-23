import React from "react";
import { ChevronDown, ChevronLeft, ArrowRight } from "lucide-react";
import { Dropdown } from "./Controls";
import { batchCount, totalExercises } from "../route.mjs";

export function RoutePlan({
  sections,
  update,
  back,
  create,
  error,
  provider,
  existing,
}) {
  const count = totalExercises(sections);
  const calls = batchCount(sections);
  return (
    <form className="stack route-plan" onSubmit={create}>
      <h2>Tu ruta de estudio</h2>
      <p aria-live="polite">
        {sections.length} {sections.length === 1 ? "tema" : "temas"} · {count}{" "}
        ejercicios
      </p>
      <small>Ajusta cuántos ejercicios quieres practicar en cada tema.</small>
      <ol>
        {sections.map((section, i) => (
          <li key={i}>
            <div>
              <b>
                <em>{i + 1}.</em> {section.title}
              </b>
              <small>{section.skills.join(" · ")}</small>
            </div>
            <Dropdown
              aria-label={"Ejercicios de " + section.title}
              value={section.count}
              onChange={(e) => update(i, Number(e.target.value))}
            >
              {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
                .filter((n) => n >= section.skills.length)
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </Dropdown>
          </li>
        ))}
      </ol>
      <small>
        {calls === 1
          ? "Se hará una consulta"
          : "Se harán " + calls + " consultas"}{" "}
        a {provider}. Si faltan ejercicios válidos, se puede repetir cada
        consulta una vez. Tu proveedor puede cobrar por el uso. La ruta se
        renueva cada tres rondas.
      </small>
      {existing && (
        <small>
          Al terminar se reemplaza la ronda actual y se conserva el historial de
          rondas completas.
        </small>
      )}
      {error}
      <div className="between wrap">
        <button type="button" className="link" onClick={back}>
          <ChevronLeft />
          Volver
        </button>
        <button type="submit" className="primary">
          Generar {count} ejercicios
          <ArrowRight />
        </button>
      </div>
    </form>
  );
}

export function TopicRoute({ deck, renderNode }) {
  const entries =
    deck.session?.entries ||
    (deck.history.at(-1)?.version === deck.version
      ? deck.history.at(-1).entries
      : []);
  const current = deck.session?.order[entries.length] ?? 0;
  const results = new Map(entries.map((e) => [e.cardIndex, e]));
  const nodes = deck.cards.map((card, i) => renderNode(card, i));
  if (!deck.sections?.length) return <div className="path">{nodes}</div>;
  let end = 0;
  return (
    <div className="topic-route">
      {deck.sections.map((section, i) => {
        const from = end;
        end += section.count;
        const part = nodes.slice(from, end);
        const done = part.filter((_, j) => results.has(from + j)).length;
        const active =
          deck.sections.length === 1 ||
          (!!deck.session && deck.cards[current].section === i);
        return (
          <details key={deck.version + "-" + i} open={active}>
            <summary>
              <span className="topic-number">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="topic-name">
                {section.title}
                <span className="track">
                  <i style={{ width: (100 * done) / section.count + "%" }} />
                </span>
              </span>
              <small>
                {done}/{section.count} <span>ejercicios</span>
              </small>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="path">{part}</div>
          </details>
        );
      })}
    </div>
  );
}
