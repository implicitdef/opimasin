import Anthropic from "@anthropic-ai/sdk";
import { MODEL, responseText } from "./anthropic-response";

const LOOKUP_SYSTEM_PROMPT = `You help a learner of Estonian who is reading a text and has selected a part of it: a word, an expression or a whole sentence.

Give a quick English translation of the selection, followed by a brief definition or explanation if it helps. Treat the selection as one whole, not word by word, and give the meaning it has in this context.

Answer in English, in one to three short sentences of plain text: no Markdown, no headings, no introduction.`;

export interface LookupContext {
  before: string;
  after: string;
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
      output_config: { effort: "low" },
    },
    { signal },
  );

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this request. Try again.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The model's answer was cut off. Try again.");
  }
  return responseText(response).trim();
}
