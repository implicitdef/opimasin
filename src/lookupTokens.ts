const WORD_PATTERN = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

export interface Token {
  text: string;
  start: number;
  isWord: boolean;
}

/** Splits a text into words and what's between them, losing nothing. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of text.matchAll(WORD_PATTERN)) {
    if (match.index > position) {
      tokens.push({
        text: text.slice(position, match.index),
        start: position,
        isWord: false,
      });
    }
    tokens.push({ text: match[0], start: match.index, isWord: true });
    position = match.index + match[0].length;
  }
  if (position < text.length) {
    tokens.push({ text: text.slice(position), start: position, isWord: false });
  }
  return tokens;
}

/** Whether a text is exactly one word (a hyphenated word counts as one). */
export function isSingleWord(text: string): boolean {
  const tokens = tokenize(text.trim());
  return tokens.length === 1 && tokens[0].isWord;
}
