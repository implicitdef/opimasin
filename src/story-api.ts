import Anthropic from "@anthropic-ai/sdk";
import { responseText } from "./anthropic-response";
import {
  buildStoryPrompt,
  STORY_GRAMMAR_REVIEW_PROMPT,
  STORY_REVIEW_PROMPT,
} from "./storyPrompt";

function makeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

/** Models offered on the Stories page, used for both writing and review. */
export const STORY_MODELS = [
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5" },
  { id: "claude-opus-5-5", label: "Opus 5.5" },
  { id: "claude-fable-5-2", label: "Fable 5.2" },
] as const;

export type StoryModel = (typeof STORY_MODELS)[number]["id"];

export const DEFAULT_STORY_MODEL: StoryModel = "claude-opus-5-5";

/**
 * If a safety classifier declines a request, the API re-runs it on this model
 * instead (server-side fallback). Each entry must be one of the requested
 * model's allowed fallback targets.
 */
const FALLBACK_MODEL: Record<StoryModel, string> = {
  "claude-sonnet-5-5": "claude-sonnet-5",
  "claude-opus-5-5": "claude-opus-5",
  "claude-fable-5-2": "claude-opus-5",
};

export const REVIEW_MODES = [
  { id: "off", label: "Off" },
  { id: "grammar", label: "Grammar only" },
  { id: "full", label: "Full (plot, coherence, grammar)" },
] as const;

export type ReviewMode = (typeof REVIEW_MODES)[number]["id"];

export const DEFAULT_REVIEW_MODE: ReviewMode = "full";

export interface WrittenStory {
  story: string;
  /** One-sentence English summary of the story's core idea. */
  summary: string;
}

/**
 * Sends one structured-output request to the chosen model and returns the
 * parsed JSON. Effort is set explicitly because the defaults differ between
 * models (Opus 5.5 defaults to medium, the others to high).
 */
export async function requestJson<T>(
  model: StoryModel,
  apiKey: string,
  params: {
    system?: string;
    content: string;
    schema: Record<string, unknown>;
  },
): Promise<T> {
  const response = await makeClient(apiKey).beta.messages.create({
    model,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: [{ model: FALLBACK_MODEL[model] }],
    ...(params.system ? { system: params.system } : {}),
    messages: [{ role: "user", content: params.content }],
    output_config: {
      effort: "high",
      format: { type: "json_schema", schema: params.schema },
    },
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this request. Try again.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The model's answer was cut off. Try again.");
  }
  return JSON.parse(responseText(response)) as T;
}

/**
 * Writes one story from the user's prompt, steering away from the ideas of the
 * stories already written in the batch (given as their summaries).
 */
export async function writeStory(
  prompt: string,
  previousSummaries: string[],
  model: StoryModel,
  apiKey: string,
): Promise<WrittenStory> {
  return requestJson<WrittenStory>(model, apiKey, {
    content: buildStoryPrompt(prompt, previousSummaries),
    schema: {
      type: "object",
      properties: {
        story: { type: "string" },
        summary: { type: "string" },
      },
      required: ["story", "summary"],
      additionalProperties: false,
    },
  });
}

/**
 * Second pass over a generated story. In "grammar" mode the model only fixes
 * Estonian grammar; in "full" mode it also fixes unclear or illogical events.
 */
export async function reviewStory(
  story: string,
  mode: Exclude<ReviewMode, "off">,
  model: StoryModel,
  apiKey: string,
): Promise<string> {
  const raw = await requestJson<{ story: string }>(model, apiKey, {
    system:
      mode === "grammar" ? STORY_GRAMMAR_REVIEW_PROMPT : STORY_REVIEW_PROMPT,
    content: `Story:\n${story}`,
    schema: {
      type: "object",
      properties: {
        story: { type: "string" },
      },
      required: ["story"],
      additionalProperties: false,
    },
  });
  return raw.story;
}
