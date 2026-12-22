import { requestJson, type StoryModel } from "./story-api";
import type { VocabPair } from "./types";

/**
 * A piece of a generated text. Joined in order, the segments make up the full
 * text; highlighted ones are the parts belonging to the target word or
 * expression (several of them when an expression is split apart).
 */
export interface TextSegment {
  text: string;
  highlight: boolean;
}

const VOCAB_TEXT_SYSTEM_PROMPT = `You write very short Estonian texts that help a learner memorize one word or expression by seeing it in context.

Rules:
- Exactly 3 sentences, in Estonian. Vocabulary MUST be A2 level, apart from the target word or expression.
- The text can be a mini story, a short dialogue or an example text (a note, a message, an announcement...): pick whatever shows the word best.
- The target word or expression MUST appear in the text, used with the meaning given. Inflect it naturally (any case, person, tense); an expression may be split apart by other words, as it would be in natural Estonian.
- Match the register of the word. If the word or expression is typically colloquial or from spoken speech, the text should sound like real spoken speech (e.g. a casual dialogue, with spoken forms and particles). If it is typically formal or written, the text should be somewhat more formal (e.g. a news snippet, an official notice, a polite letter). If it is neutral, keep the text neutral.
- The meaning of the word should be guessable from the context.
- No title, no English, no notes.

Output the text as a list of segments which, joined in order with nothing added, give the full text exactly (including spaces and punctuation). Mark as highlighted exactly the segments that are the target word or expression as it appears in the text (only its own words, without surrounding spaces or punctuation). Everything else goes in non-highlighted segments. If the expression is split, each of its parts is its own highlighted segment.`;

const SEGMENTS_SCHEMA = {
  type: "object",
  properties: {
    segments: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          highlight: { type: "boolean" },
        },
        required: ["text", "highlight"],
        additionalProperties: false,
      },
    },
  },
  required: ["segments"],
  additionalProperties: false,
};

/** Writes the 3-sentence text for one vocabulary item, with its highlights. */
export async function writeVocabText(
  item: VocabPair,
  model: StoryModel,
  apiKey: string,
): Promise<TextSegment[]> {
  const { segments } = await requestJson<{ segments: TextSegment[] }>(
    model,
    apiKey,
    {
      system: VOCAB_TEXT_SYSTEM_PROMPT,
      content: `Target word or expression: ${item.estonian}\nMeaning: ${item.english}`,
      schema: SEGMENTS_SCHEMA,
    },
  );
  const cleaned = segments.filter((s) => s.text !== "");
  if (cleaned.length === 0) {
    throw new Error("The model returned an empty text. Try again.");
  }
  if (!cleaned.some((s) => s.highlight)) {
    throw new Error("The model didn't mark the word in the text. Try again.");
  }
  return cleaned;
}
