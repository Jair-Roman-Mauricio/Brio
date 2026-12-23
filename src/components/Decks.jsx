import React, { useRef, useLayoutEffect } from "react";
import { Trash2 } from "lucide-react";
import { deckIcon } from "../icons";
import { methods, areas } from "../engine.mjs";
const A = Object.keys(areas);
const img = (n, w = 30) => (
  <img className="art" alt="" width={w} height={w} src={"./" + n + ".png"} />
);
const last = (d) => d.history.at(-1);
const percent = (r) => (r ? Math.round((100 * r.score) / r.entries.length) : 0);
// Medimos antes de reordenar y animamos los mismos botones desde su posición
// visible. Así conservan el foco, el contorno y el punto de partida entre clics.
export function useRecentMotion(firstId, menu, closeMenu) {
  const list = useRef(null);
  const before = useRef(null);
  function capture() {
    const node = list.current;
    if (
      !node?.clientHeight ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      before.current = null;
      return;
    }
    before.current = new Map(
      Array.from(node.querySelectorAll(".mini"), (card) => [
        card,
        card.getBoundingClientRect().top,
      ]),
    );
  }
  useLayoutEffect(() => {
    const node = list.current;
    const previous = before.current;
    before.current = null;
    node.scrollTop = 0;
    if (!previous || !node.clientHeight) return;
    const cards = Array.from(node.querySelectorAll(".mini"));
    const positions = cards.map((card) => card.getBoundingClientRect().top);
    const motions = [];
    cards.forEach((card, index) => {
      const dy = previous.get(card) - positions[index];
      if (!Number.isFinite(dy) || Math.abs(dy) < 0.5) return;
      const front = index === 0;
      const frames = [
        { transform: "translateY(" + dy + "px)" },
        { transform: "translateY(0px)" },
      ];
      motions.push(
        card.animate(frames, {
          id: "recent-shift",
          duration: 295,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
        }),
      );
      if (front)
        motions.push(
          card.animate(
            [{ scale: "1" }, { scale: "1.028", offset: 0.42 }, { scale: "1" }],
            { id: "recent-lift", duration: 295, easing: "ease-in-out" },
          ),
        );
    });
    let live = true;
    if (menu)
      Promise.allSettled(motions.map((m) => m.finished)).then(() => {
        if (live) closeMenu(false);
      });
    return () => {
      live = false;
      motions.forEach((m) => m.cancel());
    };
  }, [firstId, menu, closeMenu]);
  return { list, capture, pending: before };
}

export function RecentCard({ deck, selected, open }) {
  const idx = deck.seed ?? A.indexOf(deck.area);
  const unit =
    deck.seed != null ? deck.title.match(/^(Inglés \d+) · (.+)$/) : null;
  const status = deck.session
    ? deck.session.entries.length + "/" + deck.count + " ejercicios"
    : deck.round + "/3 rondas";
  return (
    <button
      className={"mini tone" + (idx % 5) + (selected ? " active" : "")}
      aria-current={selected ? "page" : undefined}
      title={deck.title}
      onClick={() => open(deck)}
    >
      {img(deckIcon(deck), 47)}
      <span className="recent-copy">
        <small>
          <b>{unit ? unit[1] : deck.area}</b>
          <span>{status}</span>
        </small>
        <strong>{unit ? unit[2] : deck.title}</strong>
      </span>
    </button>
  );
}

export function Card({ d, open, onDelete }) {
  const r = last(d)?.version === d.version ? last(d) : null,
    idx = d.seed ?? A.indexOf(d.area);
  return (
    <div className="deck-card">
      <button
        title={d.title}
        className={"tile tone" + (idx % 5)}
        onClick={() => open(d)}
      >
        <div className="between">
          <span className="deckArt">{img(deckIcon(d), 56)}</span>
        </div>
        <strong>{d.title}</strong>
        <small>
          {d.cards.length} ejercicios · {methods[d.method][0]}
        </small>
        <div className="track">
          <i
            style={{
              width:
                (d.session
                  ? (100 * d.session.entries.length) / d.count
                  : percent(r)) + "%",
            }}
          />
        </div>
        <div className="between">
          <small>
            {d.session
              ? "En curso"
              : r
                ? "Última ronda · " + percent(r) + "%"
                : "Sin empezar"}
          </small>
          <small>{d.round}/3 rondas</small>
        </div>
      </button>
      <button
        type="button"
        className="circle remove-card"
        aria-label={"Eliminar mazo «" + d.title + "»"}
        title="Eliminar mazo"
        onClick={() => onDelete(d)}
      >
        <Trash2 aria-hidden="true" />
      </button>
    </div>
  );
}
