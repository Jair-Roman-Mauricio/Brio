export const LIVES = 5;

// Keep only references to the exercises. The normal study session is independent.
export function beginChallenge(decks) {
  const order = decks.flatMap((d) =>
    d.cards.map((_, index) => ({ id: d.id, index })),
  );
  if (!order.length) throw Error("Elige al menos un mazo con ejercicios.");
  return {
    order,
    index: 0,
    total: order.length,
    solved: 0,
    lives: LIVES,
    phase: "playing",
  };
}

export function assessChallenge(game, ok) {
  if (game.phase !== "playing" || typeof ok !== "boolean") return game;
  const lives = game.lives - Number(!ok);
  return {
    ...game,
    lives,
    solved: game.solved + Number(ok),
    order: ok || !lives ? game.order : [...game.order, game.order[game.index]],
    phase: lives ? "feedback" : "lost",
  };
}

export function nextExercise(game) {
  if (game.phase !== "feedback") return game;
  return game.solved === game.total
    ? { ...game, phase: "won" }
    : { ...game, index: game.index + 1, phase: "playing" };
}
