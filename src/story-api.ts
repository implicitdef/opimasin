import Anthropic from "@anthropic-ai/sdk";
import { MODEL, responseText } from "./anthropic-response";
import { buildStoryPrompt, STORY_REVIEW_PROMPT } from "./storyPrompt";

function makeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

export interface WrittenStory {
  story: string;
  /** One-sentence English summary of the story's core idea. */
  summary: string;
}

/**
 * Writes one story from the user's prompt, steering away from the ideas of the
 * stories already written in the batch (given as their summaries).
 */
export async function writeStory(
  prompt: string,
  previousSummaries: string[],
  apiKey: string,
): Promise<WrittenStory> {
  const response = await makeClient(apiKey).messages.create({
    model: MODEL,
    max_tokens: 4096,
    messages: [
      { role: "user", content: buildStoryPrompt(prompt, previousSummaries) },
    ],
    output_config: {
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            story: { type: "string" },
            summary: { type: "string" },
          },
          required: ["story", "summary"],
          additionalProperties: false,
        },
      },
    },
  });

  return JSON.parse(responseText(response)) as WrittenStory;
}

/**
 * Second pass over a generated story: the model fixes small logical or
 * grammatical issues, editing at most a line or two.
 */
export async function reviewStory(
  story: string,
  apiKey: string,
): Promise<string> {
  const content = `Story:\n${story}`;

  const response = await makeClient(apiKey).messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: STORY_REVIEW_PROMPT,
    messages: [{ role: "user", content }],
    output_config: {
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            story: { type: "string" },
          },
          required: ["story"],
          additionalProperties: false,
        },
      },
    },
  });

  const raw = JSON.parse(responseText(response)) as { story: string };
  return raw.story;
}
