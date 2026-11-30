import { shuffle } from "./shuffle";

/**
 * Picks one idea for each story of a batch. Ideas are dealt from a shuffled
 * deck so none repeats within the batch, unless the deck runs out, in which
 * case it is reshuffled. Returns undefined entries if there are no ideas.
 */
export function pickIdeasForBatch(
  ideas: string[],
  storyCount: number,
): (string | undefined)[] {
  if (ideas.length === 0)
    return Array.from({ length: storyCount }, () => undefined);
  let deck = shuffle(ideas);
  return Array.from({ length: storyCount }, () => {
    if (deck.length === 0) deck = shuffle(ideas);
    return deck.pop();
  });
}

export const STORY_SEPARATOR = "\n\n-------------------\n\n";

export function joinStories(stories: string[]): string {
  return stories.map((s) => s.trim()).join(STORY_SEPARATOR);
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
