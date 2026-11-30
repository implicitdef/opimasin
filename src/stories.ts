export const STORY_SEPARATOR = "\n\n-------------------\n\n";

export function joinStories(stories: string[]): string {
  return stories.map((s) => s.trim()).join(STORY_SEPARATOR);
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
