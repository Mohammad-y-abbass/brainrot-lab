const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const OPENING = /^[\p{Ps}\p{Pi}]+$/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

/** The words as written, with punctuation attached. Scripts without spaces are segmented. */
export function segmentWords(text: string): string[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((chunk) => (UNSPACED.test(chunk) ? segmentChunk(chunk) : [chunk]));
}

function segmentChunk(chunk: string): string[] {
  const words: string[] = [];
  let prefix = '';
  for (const { segment } of segmenter.segment(chunk)) {
    if (WORD_CHARACTER.test(segment)) {
      words.push(prefix + segment);
      prefix = '';
    } else if (words.length === 0 || prefix || OPENING.test(segment)) {
      prefix += segment;
    } else {
      words[words.length - 1] += segment;
    }
  }
  if (prefix) words.push((words.pop() ?? '') + prefix);
  return words;
}
