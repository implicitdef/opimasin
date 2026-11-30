import Anthropic from "@anthropic-ai/sdk";
import { MODEL, responseText } from "./anthropic-response";
import { buildStoryPrompt, STORY_REVIEW_PROMPT } from "./storyPrompt";

function makeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

export interface GeneratedStory {
  /** The story as first written. */
  draft: string;
  /** The story after the review pass. */
  final: string;
}

/** Writes a story from the given prompt, then runs it through the review pass. */
export async function generateStory(
  prompt: string,
  apiKey: string,
): Promise<GeneratedStory> {
  const draft = await writeStory(prompt, apiKey);
  const final = await reviewStory(draft, apiKey);
  return { draft, final };
}

async function writeStory(prompt: string, apiKey: string): Promise<string> {
  const response = await makeClient(apiKey).messages.create({
    model: MODEL,
    max_tokens: 4096,
    messages: [{ role: "user", content: buildStoryPrompt(prompt) }],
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

/**
 * Second pass over a generated story: the model fixes small logical or
 * grammatical issues, editing at most a line or two.
 */
async function reviewStory(story: string, apiKey: string): Promise<string> {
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
