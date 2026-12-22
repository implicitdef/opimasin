import Anthropic from "@anthropic-ai/sdk";
import { MODEL, responseText } from "./anthropic-response";
import { createLookupCache } from "./lookupCache";

const EFFORT = "low";

const WORD_SYSTEM_PROMPT = `You are an Estonian-English dictionary for a learner of Estonian. You are given one Estonian word as it appeared in a text, usually inflected, without its context.

List every base form (dictionary headword) that this exact form can come from, most common first. Many forms are ambiguous: the same form can belong to a verb and to a noun or adjective, or to several different words. Include each real possibility, but only ones whose inflection really produces this exact form. Ignore capitalization, which may only come from the start of a sentence.

For each base form, give:
- baseForm: the ma-infinitive for verbs; the nominative singular for nouns, adjectives, pronouns and numerals (nominative plural if the word only exists in the plural); the word itself for words that don't inflect.
- partOfSpeech: in English, lowercase (e.g. "verb", "noun", "adjective", "adverb").
- translations: the usual English translations of the base form, most common first, short, without near-duplicates. Give verbs with "to".

If two different words share the same base form, list them separately. If it isn't an Estonian word, return an empty list.`;

const WORD_SCHEMA = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          baseForm: { type: "string" },
          partOfSpeech: { type: "string" },
          translations: { type: "array", items: { type: "string" } },
        },
        required: ["baseForm", "partOfSpeech", "translations"],
        additionalProperties: false,
      },
    },
  },
  required: ["entries"],
  additionalProperties: false,
};

/** One base form that a looked-up word can come from. */
export interface WordEntry {
  baseForm: string;
  partOfSpeech: string;
  translations: string[];
}

const LOOKUP_SYSTEM_PROMPT = `You help a learner of Estonian who is reading a text and has selected a part of it: a word, an expression or a whole sentence.

Give a quick English translation of the selection, followed by a brief definition or explanation if it helps. Treat the selection as one whole, not word by word, and give the meaning it has in this context.

Answer in English, in one to three short sentences of plain text: no Markdown, no headings, no introduction.`;

export interface LookupContext {
  before: string;
  after: string;
}

const wordCache = createLookupCache<WordEntry[]>(
  "opimasin-lookup-words",
  [MODEL, EFFORT, WORD_SYSTEM_PROMPT].join("\n"),
  1000,
);

// Smaller, because each entry's key includes the surrounding text.
const contextCache = createLookupCache<string>(
  "opimasin-lookup-in-context",
  [MODEL, EFFORT, LOOKUP_SYSTEM_PROMPT].join("\n"),
  200,
);

/** Capitals are ignored, as they are by the lookup itself. */
function wordKey(word: string): string {
  return word.toLowerCase();
}

function contextKey(selection: string, context: LookupContext): string {
  return JSON.stringify([selection, context.before, context.after]);
}

/** The answer of an earlier `lookUpWord` for the same word, if still kept. */
export function cachedWord(word: string): WordEntry[] | undefined {
  return wordCache.get(wordKey(word));
}

/** Same for `defineSelection`, with the same selection and context. */
export function cachedDefinition(
  selection: string,
  context: LookupContext,
): string | undefined {
  return contextCache.get(contextKey(selection, context));
}

function checkedText(response: Anthropic.Message): string {
  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this request. Try again.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The model's answer was cut off. Try again.");
  }
  return responseText(response).trim();
}

/**
 * Lists the possible base forms of a single word with their translations.
 * Deliberately given no context, to get the general meanings of the word.
 */
export async function lookUpWord(
  word: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<WordEntry[]> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 4096,
      system: WORD_SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Word: ${word}` }],
      output_config: {
        effort: EFFORT,
        format: { type: "json_schema", schema: WORD_SCHEMA },
      },
    },
    { signal },
  );

  const raw = JSON.parse(checkedText(response)) as { entries: WordEntry[] };
  // An empty answer may be a miss, so it's worth asking again next time.
  if (raw.entries.length > 0) wordCache.set(wordKey(word), raw.entries);
  return raw.entries;
}

/** Defines a word or passage as a whole, as used in its surrounding text. */
export async function defineSelection(
  selection: string,
  context: LookupContext,
  apiKey: string,
  signal: AbortSignal,
): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 4096,
      system: LOOKUP_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Text, with the selection marked:\n${context.before}<selection>${selection}</selection>${context.after}\n\nSelection: ${selection}`,
        },
      ],
      output_config: { effort: EFFORT },
    },
    { signal },
  );

  const definition = checkedText(response);
  contextCache.set(contextKey(selection, context), definition);
  return definition;
}
