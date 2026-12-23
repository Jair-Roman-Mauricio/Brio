// Narrative subjects and the subject of a direct question are not interchangeable.
export const rolePrompt =
  " En diálogos plantea la tarea en segunda persona y di explícitamente quién habla, a quién se dirige y de quién se habla. El estudiante debe saber qué papel interpreta. Si debe preguntar a alguien por su familia, dirígelo a esa persona, no la presentes como quien pregunta. Distingue preguntar a alguien, hablar de alguien con otra persona y hablar de uno mismo. Si exiges un sustantivo en lugar de un pronombre o un posesivo, indícalo sin dar la respuesta. Para preguntas de sí/no con be especifica si se practica el orden interrogativo neutro. Antes de entregar cada ejercicio, léelo desde el punto de vista del alumno y comprueba la coherencia de persona, posesivo e interlocutor en q, contexto, respuesta, pista y explicación.";

export const gradingRoles =
  " En diálogos determina primero quién habla, a quién y sobre quién. La referencia es un ejemplo. Si la consigna admite varias perspectivas, acepta toda interpretación razonable y explícala. Acepta pronombres con referente claro si no se exigió un sustantivo. No penalices un cambio de persona inducido por una consigna ambigua. Evalúa el orden interrogativo por separado: con be, una pregunta neutra de sí/no invierte verbo y sujeto. El orden declarativo con entonación de pregunta puede expresar sorpresa o confirmación, pero no cumple una petición explícita de inversión. No inventes restricciones.";

const direct =
  /^(?:(?:why|where|when|how|what|who)\s+)?(?:am|is|are|was|were|do|does|did|can|could|will|would|have|has)\s+(?:you|your)\b/i;
// No listener was named between "ask" and "whether". Do not reject e.g.
// "A boy wants to ask his friend whether her parents ...".
const indirect =
  /^(?:(?:a|an|the) [\p{L} -]{1,45}|he|she|[\p{L}]+) (?:wants|needs|would like) to ask (?:if|whether) (?:his|her|their|he|she|they)\b/iu;
const indirectEs =
  /^(?:(?:un|una|el|la) [\p{L} -]{1,45}|[\p{L}]+) (?:quiere|necesita|desea) preguntar si (?:sus?|él|ella|ellos|ellas)\b/iu;
export function conflictingRoles(q, answer) {
  if (
    typeof q !== "string" ||
    typeof answer !== "string" ||
    !direct.test(answer.trim())
  )
    return false;
  return (
    indirect.test(q.trim()) ||
    indirectEs.test(q.trim()) ||
    /^(?:you (?:want|need) to ask (?:whether|if) (?:you|your)|(?:tú )?(?:quieres|necesitas) preguntar si (?:tus?|eres|estás))\b/iu.test(
      q.trim(),
    )
  );
}

// Only rewrite simple origin questions where the noun, number, country and
// reference agree. Never infer a new answer or silently drop extra constraints.
const relatives = new Map([
  ["parents", "padres"],
  ["brothers", "hermanos"],
  ["sisters", "hermanas"],
  ["grandparents", "abuelos"],
  ["cousins", "primos"],
  ["friends", "amigos"],
  ["mother", "madre"],
  ["father", "padre"],
  ["brother", "hermano"],
  ["sister", "hermana"],
  ["grandmother", "abuela"],
  ["grandfather", "abuelo"],
]);
export function repairOrigin(card, lang) {
  if (!conflictingRoles(card.q, card.answer)) return card;
  const match = card.answer
    .trim()
    .match(/^(Is|Are) your ([a-z]+) from ([\p{L} ’'-]{2,55})\?$/u);
  if (!match) return card;
  const [, verb, noun, country] = match;
  const spanish = relatives.get(noun);
  const plural = verb === "Are";
  if (!spanish || plural !== noun.endsWith("s")) return card;
  const source = card.q.trim().replace(/\s+/g, " ");
  const scene = source.split(/[.!?]/)[0];
  const tail = source.slice(scene.length + 1).trim();
  if (
    tail &&
    !/^(?:write|form|make) (?:a|the) (?:complete )?yes\/no question(?: in English)?\.?$|^(?:escribe|forma|formula) (?:la|una) pregunta (?:completa )?(?:de sí o no|cerrada)(?: en inglés)?\.?$/i.test(
      tail,
    )
  )
    return card;
  const esScene = scene.match(
    / si (sus?) ([\p{L}]+) (es|son) de ([\p{L} ’'-]+)$/iu,
  );
  if (lang === "en") {
    const clause = scene.split(/ (?:whether|if) (?:his|her|their) /i).at(-1);
    if (clause !== noun + " " + verb.toLowerCase() + " from " + country)
      return card;
  } else if (
    !esScene ||
    esScene[2] !== spanish ||
    esScene[3] !== (plural ? "son" : "es")
  )
    return card;
  const en = {
    q: `You are talking to Ben. Ask Ben directly if his ${noun} ${verb.toLowerCase()} from ${country}. Write a standard yes/no question with be. Use the noun “${noun}” with a possessive adjective.`,
    hint: "Who are you speaking to? Choose the possessive for that person. Put the verb before the subject.",
    why: `You are asking Ben directly, so use “your” before “${noun}”. In a standard yes/no question, “${verb.toLowerCase()}” goes before the subject “your ${noun}”.`,
  };
  const place =
    {
      Canada: "Canadá",
      Peru: "Perú",
      Mexico: "México",
      Spain: "España",
      Brazil: "Brasil",
      France: "Francia",
      Germany: "Alemania",
      England: "Inglaterra",
      Japan: "Japón",
    }[country] || country;
  if (
    esScene &&
    (esScene[4] !== place || esScene[1] !== (plural ? "sus" : "su"))
  )
    return card;
  const es = {
    q: `Hablas con Ben. Pregúntale directamente si ${plural ? "sus" : "su"} ${spanish} ${plural ? "son" : "es"} de ${place}. Escribe en inglés una pregunta de sí o no con be en orden interrogativo. Usa el sustantivo «${noun}» con un adjetivo posesivo.`,
    hint: "¿A quién te diriges? Elige el posesivo para esa persona. Coloca el verbo antes del sujeto.",
    why: `Le preguntas directamente a Ben. Por eso usas «your» antes de «${noun}». En una pregunta neutra de sí o no, «${verb.toLowerCase()}» va antes del sujeto «your ${noun}».`,
  };
  return lang === "en"
    ? { ...card, ...en, alternate: es }
    : { ...card, ...es, alternate: en };
}

export function repairDeckRoles(deck) {
  if (
    !deck.ai ||
    deck.area !== "Inglés" ||
    !["recall", "flash", "mix"].includes(deck.method)
  )
    return deck;
  const original = deck.originalLang || "es";
  const cards = deck.cards.map((c) => {
    const fixed = repairOrigin(c, original);
    if (
      fixed !== c ||
      !c.alternate ||
      !conflictingRoles(c.alternate.q, c.answer)
    )
      return fixed;
    // A good original may already have a misleading translation cached.
    const translated = repairOrigin(
      { ...c.alternate, answer: c.answer },
      original === "es" ? "en" : "es",
    );
    if (!translated.alternate) return c;
    const { q, hint, why } = translated;
    return { ...c, alternate: { q, hint, why } };
  });
  if (cards.every((card, i) => card === deck.cards[i])) return deck;
  const s = deck.session;
  const index = s?.order[s.entries.length];
  const shown = (c) =>
    (deck.instructionLang || "es") === original ? c?.q : c?.alternate?.q;
  const retry =
    shown(cards[index]) !== shown(deck.cards[index]) &&
    s?.pending?.review?.ok === false &&
    !s.pending.review.revealed;
  // Only the uncommitted assessment for the repaired prompt can be retried.
  // Keep the draft, completed attempts and previous rounds untouched.
  return {
    ...deck,
    cards,
    ...(retry && {
      session: { ...s, pending: { ...s.pending, review: null, hint: false } },
    }),
  };
}
