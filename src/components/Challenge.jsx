import React from "react";
import { Heart, Check, ArrowRight, RotateCcw } from "lucide-react";
import { deckIcon } from "../icons";
import { methods } from "../engine.mjs";
import { LIVES } from "../challenge.mjs";
import { Pet } from "./Controls";

export function Lives({ left = LIVES }) {
  return (
    <span role="status" className="lives">
      <span className="life-count">
        {left} de {LIVES} vidas
      </span>
      {Array.from({ length: LIVES }, (_, i) => (
        <Heart
          key={i}
          aria-hidden="true"
          className={i < left ? "full" : "spent"}
        />
      ))}
    </span>
  );
}

export function ChallengePicker({ decks, ids, select, start, add }) {
  const total = decks.reduce(
    (n, d) => n + (ids.includes(d.id) ? d.cards.length : 0),
    0,
  );
  return (
    <>
      <div className="between wrap">
        <h1>Desafío</h1>
        <Lives />
      </div>
      <p className="rules">
        Tienes <b>5 vidas</b> para acertar todos los ejercicios. Si fallas o
        revelas la respuesta, pierdes una vida y la pregunta vuelve al final.
        Sin vidas, vuelves al inicio.
      </p>
      {!decks.length ? (
        <button className="primary" onClick={add}>
          Añadir mazo
        </button>
      ) : (
        <>
          <div className="between">
            <h3>Elige tus mazos</h3>
            <button
              className="link"
              onClick={() =>
                select(
                  ids.length === decks.length ? [] : decks.map((d) => d.id),
                )
              }
            >
              {ids.length === decks.length
                ? "Quitar selección"
                : "Elegir todos"}
            </button>
          </div>
          <div className="arena">
            {decks.map((d) => {
              const checked = ids.includes(d.id);
              return (
                <button
                  className="glass contender"
                  key={d.id}
                  aria-pressed={checked}
                  onClick={() =>
                    select(
                      checked
                        ? ids.filter((id) => id !== d.id)
                        : [...ids, d.id],
                    )
                  }
                >
                  <img
                    alt=""
                    className="art"
                    src={"./" + deckIcon(d) + ".png"}
                    width="49"
                    height="49"
                  />
                  <span>
                    <b>{d.title}</b>
                    <small>
                      {d.cards.length} ejercicios · {methods[d.method][0]}
                    </small>
                  </span>
                  <span className="tick">{checked && <Check />}</span>
                </button>
              );
            })}
          </div>
          <div className="challenge-start glass between wrap">
            <div aria-live="polite">
              <b>
                {ids.length === 1 ? "1 mazo" : ids.length + " mazos"} · {total}{" "}
                ejercicios
              </b>
              <small>Tu progreso normal se conserva.</small>
            </div>
            <button className="primary" disabled={!total} onClick={start}>
              Iniciar desafío <ArrowRight />
            </button>
          </div>
        </>
      )}
    </>
  );
}

export function ChallengeEnd({ game, card, retry, back }) {
  const lost = game.phase === "lost";
  return (
    <section className="glass panel result stack challenge-end">
      <Pet />
      <Lives left={game.lives} />
      <h1 role="status">
        {lost ? "Te quedaste sin vidas" : "¡Desafío superado!"}
      </h1>
      <p>
        Resolviste {game.solved} de {game.total} ejercicios.
        {lost && " Vuelve al primero con 5 vidas."}
      </p>
      {lost && (
        <div className="tip">
          <b>{card.q}</b>
          <pre>{card.answer}</pre>
          {card.why}
        </div>
      )}
      <button className="primary" onClick={retry}>
        <RotateCcw />
        Volver a empezar
      </button>
      <button className="link" onClick={back}>
        Elegir mazos
      </button>
    </section>
  );
}
