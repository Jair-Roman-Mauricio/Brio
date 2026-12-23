import React from "react";
import { Languages } from "lucide-react";
import { Dropdown } from "./Controls";
import { languages } from "../instructions.mjs";

export function Analysis({ review }) {
  const en = review.lang === "en";
  return (
    <>
      {review.comment && <p>{review.comment}</p>}
      {review.issues?.length > 0 && (
        <ol className="analysis-list">
          {review.issues.map((issue, i) => (
            <li key={i}>
              <strong>{issue.title}</strong>
              <p>{issue.reason}</p>
              <p className="remedy">
                <b>{en ? "Try this" : "Cómo corregirlo"}</b> {issue.fix}
              </p>
            </li>
          ))}
        </ol>
      )}
      {review.delivery && (
        <div className="delivery">
          <b>{en ? "How you explained it" : "Cómo lo explicaste"}</b>
          <p>{review.delivery}</p>
        </div>
      )}
    </>
  );
}

export function Feedback({
  review,
  card,
  reply,
  playing,
  lost,
  change,
  usesAI,
  analyze,
  translateReason,
}) {
  const en = review.lang === "en";
  const wrong = review.ok === false;
  const heading = review.manual
    ? en
      ? "Compare your answer"
      : "Compara tu respuesta"
    : review.ok
      ? en
        ? "Well done!"
        : "¡Bien hecho!"
      : en
        ? "Review your answer"
        : "Análisis de tu intento";
  return (
    <div
      lang={review.lang}
      className={
        "feedback " + (review.manual ? "" : review.ok ? "right" : "wrong")
      }
    >
      <div className="between wrap review-head">
        <b role="status">{heading}</b>
        <span
          className="language"
          title={
            usesAI
              ? "La traducción de la explicación usa tu IA"
              : "Idioma de la explicación"
          }
        >
          <Languages aria-hidden="true" />
          <Dropdown
            aria-label="Idioma de la explicación"
            value={review.lang}
            onChange={(e) => change(e.target.value)}
          >
            {Object.entries(languages).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
                {k !== review.lang && usesAI ? " · IA" : ""}
              </option>
            ))}
          </Dropdown>
        </span>
      </div>
      {playing && wrong && !lost && (
        <p role="status">
          {en
            ? "You lost one life. This question will come back at the end."
            : "Perdiste una vida. Esta pregunta volverá al final."}
        </p>
      )}
      {review.revealed && !playing && (
        <p>
          {en
            ? "Answer revealed. We’ll revisit this concept."
            : "Solución revelada. Repasaremos este concepto."}
        </p>
      )}
      {wrong && reply && !review.revealed && (
        <div className="review-answer">
          <small>{en ? "Your answer" : "Tu respuesta"}</small>
          <pre>{reply}</pre>
        </div>
      )}
      <Analysis review={review} />
      {wrong && reply && !review.revealed && !review.issues?.length && (
        <button className="link" onClick={analyze}>
          {en ? "Explain my mistakes · AI" : "Analizar mis errores · IA"}
        </button>
      )}
      <div className="review-answer solution">
        <small>{en ? "Reference answer" : "Respuesta de referencia"}</small>
        <pre>{card.answer}</pre>
      </div>
      {!review.issues?.length && !review.why && !review.comment && card.why && (
        <button className="link" onClick={translateReason}>
          {en ? "Translate explanation · AI" : "Traducir explicación · IA"}
        </button>
      )}
      {!review.issues?.length &&
        review.why &&
        review.why !== review.comment && <p>{review.why}</p>}
    </div>
  );
}
