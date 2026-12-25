/** Finds the JSON value in a model's reply, or returns undefined. */
export function extractJson(reply: string): unknown {
  const answer = stripThinking(reply);
  const fenced = /```(?:\w+)?\s*\n?([\s\S]*?)```/.exec(answer)?.[1];
  // The raw reply comes first: a JSON string may itself contain tags or fences.
  for (const candidate of [reply, answer, fenced, outermost(answer)]) {
    const value = candidate && tryParse(candidate);
    if (typeof value === 'object' && value !== null) return value;
  }
  return undefined;
}

/** Some open models write their thoughts into the reply, sometimes without the opening tag. */
export function stripThinking(reply: string): string {
  return reply
    .replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, '')
    .replace(/^[\s\S]*<\/think(ing)?>/i, '')
    .trim();
}

/** The widest span that could be an object or array, to skip chatter around it. */
function outermost(text: string): string | undefined {
  const start = text.search(/[{[]/);
  if (start < 0) return undefined;
  const end = text.lastIndexOf(text[start] === '{' ? '}' : ']');
  return end > start ? text.slice(start, end + 1) : undefined;
}

function tryParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
