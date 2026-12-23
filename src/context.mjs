// Earlier decks kept scene, source text and instructions in one paragraph.
// Recover boundaries from the Spanish original. Never use the English rendering
// of the source as the cue, even if it differs from the reference answer.
export function legacyParts(text) {
  const match = text?.match(
    /^([\s\S]+?)(?:\n\n|(?<=[.!?][”»"']?)\s+(?=(?:escribe|traduce|usa|utiliza|forma|redacta|formula|di|dile|responde|pregunta|write|translate|use|form|make|say|tell|answer|ask)\b))([\s\S]+)$/i,
  );
  return match ? { source: match[1], task: match[2] } : { source: text };
}

const unquote = (s) => s.trim().replace(/^[“«"'](.+)[”»"'][.]?$/s, "$1");
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const end = (s) => (/[.?!]$/.test(s) ? s : s + ".");
const say =
  /^(?:(.+?)(?:,? y |[.,] ))?(?:tú )?(?:quieres|deseas|necesitas|debes|tienes que) (?:decir|expresar|comunicar|contar|explicar)(?:le)?(?: en inglés)?(?: que |:\s*|\s+(?=[“«"]))(.+)$/is;
const sayEn =
  /^(.*?)(?:\byou )?(?:want|wish|need|have) to (?:say|express|tell|communicate)\b/is;

function englishIntro(scene, translated) {
  // Common prompts are recoverable offline, even from task-only translations.
  const about = scene.match(
    /^(?:[Ee]stás hablando|[Hh]ablas) (?:de|sobre) (\p{Lu}\p{L}*(?: \p{Lu}\p{L}*)*)\.?$/u,
  );
  if (about) return "You are talking about " + about[1];
  return translated
    ?.match(sayEn)?.[1]
    .replace(/(?:,? and |[.,]\s*)$/i, "")
    .trim();
}

// Split a recognizable wrapper even if a provider still returns the old format.
export function splitCue(source, english) {
  const match = source?.trim().match(say);
  if (!match) return null;
  const scene = match[1] || "";
  return {
    scene,
    intro: scene ? englishIntro(scene, english) : "",
    phrase: capitalize(unquote(match[2])),
  };
}

export function legacyEnglish({ source, task }, english) {
  const en = legacyParts(english);
  const cue = splitCue(source, en.source);
  if (cue) {
    if (cue.scene && !cue.intro) return null;
    const intro = cue.intro
      ? /^You (?:are|have|meet|work|see|live) /i.test(cue.intro)
        ? cue.intro + " and want to say"
        : end(cue.intro) + " You want to say"
      : "You want to say";
    return {
      intro,
      phrase: cue.phrase,
      task:
        en.task ||
        (task && /^(write|translate|use|form|make)\b/i.test(english)
          ? english
          : undefined),
    };
  }
  if (!source || !task || !en.task) return null;
  // Some older prompts embed the actual message *in* the imperative.
  const embedded = task.match(
    /^(?:di(?:le)?|escribe|responde) en inglés (?:diciendo )?que (.+?)(?=,? (?:usando|utilizando|con el verbo) |\. |[.]?$)/is,
  );
  if (embedded) {
    const tail = en.task.match(
      /\b(?:using |with the verb |use |include ).+$/is,
    )?.[0];
    const phrase = end(capitalize(embedded[1].replace(/ y que /g, " y ")));
    // Avoid repeating the English version of the same message as the scene.
    const subject = en.source.match(/^(.+? says?) that /i);
    return {
      intro: subject ? subject[1] : en.source,
      phrase,
      task:
        tail && /^(using|with) /i.test(tail)
          ? "Write the sentence in English " + tail
          : tail && capitalize(tail),
    };
  }
  const colon = source.match(/^(.+?):\s+(.+)$/s);
  if (colon && en.source.includes(":") && !colon[2].includes("?"))
    return {
      intro: end(en.source.split(":")[0]),
      phrase: capitalize(unquote(colon[2])),
      task: en.task,
    };
  // Keep a question supplied by a conversation partner, but hide the reply.
  const dialog = source.match(/^(.+?\?)\s+(.+)$/s);
  if (dialog && en.source.includes("?"))
    return {
      intro: en.source.match(/^.+?\?[’”"']?/s)[0],
      phrase: dialog[2],
      task: en.task,
    };
  if (/^(?:formula|pregunta) en inglés\b/i.test(task))
    return { intro: en.source, phrase: "", task: en.task };
  return null;
}
