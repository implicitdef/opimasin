import { Check, Copy, GitCompare, RefreshCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ApiKeyModal from "./ApiKeyModal";
import { useApiKey } from "./CredentialsContext";
import { LookupArea, LookupWords } from "./LookupText";
import PageMain from "./PageMain";
import YellowDescription from "./YellowDescription";
import {
  DEFAULT_REVIEW_MODE,
  DEFAULT_STORY_MODEL,
  REVIEW_MODES,
  reviewStory,
  STORY_MODELS,
  writeStory,
  type ReviewMode,
  type StoryModel,
} from "./story-api";
import { playCorrectSound } from "./sound";
import { countEdits, diffStory } from "./storyDiff";
import { countWords, joinStories } from "./stories";
import { DEFAULT_STORY_PROMPT } from "./storyPrompt";
import { usePersistedState } from "./usePersistedState";

type LoadingPhase = "waiting" | "writing" | "reviewing";

type StorySlot =
  | { status: "loading"; phase?: LoadingPhase }
  // `story` is the reviewed (final) version. `draft` is the version from
  // before the review; it's missing on slots saved before it was kept.
  | { status: "done"; draft?: string; story: string }
  | { status: "error"; message: string };

const COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function StoriesPage() {
  const { apiKey, setApiKey } = useApiKey();
  const [count, setCount] = usePersistedState("opimasin-stories-count", 6);
  const [prompt, setPrompt] = usePersistedState(
    "opimasin-stories-prompt",
    DEFAULT_STORY_PROMPT,
  );
  const [storedModel, setModel] = usePersistedState<string>(
    "opimasin-stories-model",
    DEFAULT_STORY_MODEL,
  );
  const [storedReviewMode, setReviewMode] = usePersistedState<string>(
    "opimasin-stories-review",
    DEFAULT_REVIEW_MODE,
  );
  // Stored values may come from an older version with different options.
  const model: StoryModel =
    STORY_MODELS.find((m) => m.id === storedModel)?.id ?? DEFAULT_STORY_MODEL;
  const reviewMode: ReviewMode =
    REVIEW_MODES.find((m) => m.id === storedReviewMode)?.id ??
    DEFAULT_REVIEW_MODE;
  const [slots, setSlots] = usePersistedState<StorySlot[]>(
    "opimasin-stories-results",
    [],
  );
  const [pendingAction, setPendingAction] = useState<
    ((key: string) => void) | null
  >(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [showReview, setShowReview] = useState(false);

  // Lets the sequential generation loop stop once the page is left.
  const mountedRef = useRef(false);
  // Set when a generation starts, so the sound plays once it fully settles
  // (and not when loading slots restored from storage are dropped on mount).
  const generatingRef = useRef(false);

  // Calls still in flight when the page was left are lost: drop their slots.
  useEffect(() => {
    mountedRef.current = true;
    setSlots((prev) => prev.filter((s) => s.status !== "loading"));
    return () => {
      mountedRef.current = false;
    };
  }, [setSlots]);

  const isLoading = slots.some((s) => s.status === "loading");
  const stories = slots.flatMap((s) => (s.status === "done" ? [s.story] : []));
  const hasDrafts = slots.some((s) => s.status === "done" && s.draft);
  const allText = joinStories(stories);

  // Reviews run in the background, so the batch is only finished once no slot
  // is loading anymore.
  useEffect(() => {
    if (!generatingRef.current || isLoading) return;
    generatingRef.current = false;
    if (stories.length > 0) playCorrectSound();
  }, [isLoading, stories.length]);

  function withApiKey(action: (key: string) => void) {
    if (apiKey) {
      action(apiKey);
    } else {
      setPendingAction(() => action);
    }
  }

  function handleApiKeySubmit(key: string) {
    setApiKey(key);
    const action = pendingAction;
    setPendingAction(null);
    action?.(key);
  }

  /**
   * Writes the stories one after another, each one told to avoid the ideas of
   * the previous ones (via their summaries). A story's review runs in the
   * background while the next one is being written.
   */
  async function runGeneration(key: string) {
    generatingRef.current = true;
    setSlots(
      Array.from({ length: count }, () => ({
        status: "loading",
        phase: "waiting",
      })),
    );
    const summaries: string[] = [];
    for (let i = 0; i < count; i++) {
      if (!mountedRef.current) return;
      updateSlot(i, { status: "loading", phase: "writing" });
      let draft: string;
      try {
        const written = await writeStory(prompt, summaries, model, key);
        draft = written.story;
        summaries.push(written.summary);
      } catch (err) {
        updateSlot(i, errorSlot(err));
        continue;
      }
      if (reviewMode === "off") {
        updateSlot(i, { status: "done", story: draft });
        continue;
      }
      updateSlot(i, { status: "loading", phase: "reviewing" });
      reviewStory(draft, reviewMode, model, key).then(
        (final) => updateSlot(i, { status: "done", draft, story: final }),
        (err: unknown) => updateSlot(i, errorSlot(err)),
      );
    }
  }

  function updateSlot(index: number, slot: StorySlot) {
    setSlots((prev) => prev.map((s, i) => (i === index ? slot : s)));
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(allText);
      setCopyError(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <PageMain gap={4}>
      <YellowDescription>
        Generates several short stories in Estonian at once, to read together as
        one longer text. Each story is written from the prompt below, which you
        can edit. You can pick the model, and whether each story then gets a
        review pass (grammar only, or also plot and coherence). Your choices are
        remembered. Click a word in a story, or drag over several, to get a
        definition.
      </YellowDescription>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="stories-prompt"
            className="text-sm font-semibold text-gray-700"
          >
            Prompt
          </label>
          {prompt !== DEFAULT_STORY_PROMPT && (
            <button
              onClick={() => setPrompt(DEFAULT_STORY_PROMPT)}
              disabled={isLoading}
              className="text-xs text-blue-700 hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Reset to default
            </button>
          )}
        </div>
        <textarea
          id="stories-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isLoading}
          rows={8}
          className="w-full border-2 border-black rounded-md p-2 text-sm bg-slate-100"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Model:
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={isLoading}
            className="border-2 border-black rounded-md px-2 py-1.5 text-sm bg-slate-100"
          >
            {STORY_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Review:
          <select
            value={reviewMode}
            onChange={(e) => setReviewMode(e.target.value)}
            disabled={isLoading}
            className="border-2 border-black rounded-md px-2 py-1.5 text-sm bg-slate-100"
          >
            {REVIEW_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Stories:
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            disabled={isLoading}
            className="border-2 border-black rounded-md px-2 py-1.5 text-sm bg-slate-100"
          >
            {COUNT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => withApiKey(runGeneration)}
          disabled={isLoading || prompt.trim() === ""}
          className="flex items-center gap-1.5 bg-blue-700 text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-blue-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isLoading && <RefreshCcw size={14} className="animate-spin" />}
          Generate stories
        </button>
      </div>

      {stories.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-gray-700">
            {stories.length} {stories.length === 1 ? "story" : "stories"},{" "}
            {countWords(stories.join(" "))} words
          </h2>
          <div className="flex items-center gap-2">
            {hasDrafts && (
              <button
                onClick={() => setShowReview((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  showReview
                    ? "border-blue-700 bg-blue-50 text-blue-800"
                    : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                <GitCompare size={14} />
                {showReview ? "Hide review changes" : "Show review changes"}
              </button>
            )}
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
            >
              {copied ? (
                <Check size={14} className="text-green-600" />
              ) : (
                <Copy size={14} />
              )}
              {copied ? "Copied!" : "Copy all"}
            </button>
          </div>
        </div>
      )}
      {copyError && (
        <label className="flex flex-col gap-1 text-xs text-gray-500">
          Couldn't copy automatically, so copy the text from here:
          <textarea
            readOnly
            value={allText}
            onFocus={(e) => e.target.select()}
            rows={6}
            className="w-full border-2 border-black rounded-md p-2 text-sm text-gray-900 bg-slate-100"
          />
        </label>
      )}

      <div className="flex flex-col gap-4">
        {slots.map((slot, i) => (
          <div
            key={i}
            className="border-2 border-black rounded-md bg-slate-50 p-3 text-sm"
          >
            {slot.status === "loading" && (
              <span className="flex items-center gap-1.5 text-blue-700">
                <RefreshCcw size={14} className="animate-spin" />
                {slot.phase === "waiting"
                  ? "Waiting…"
                  : slot.phase === "reviewing"
                    ? reviewMode === "grammar"
                      ? `Checking grammar of story ${i + 1}…`
                      : `Reviewing story ${i + 1}…`
                    : `Writing story ${i + 1}…`}
              </span>
            )}
            {slot.status === "done" &&
              (!showReview || slot.draft === undefined ? (
                <LookupArea id={`story-${i}`} text={slot.story}>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    <LookupWords text={slot.story} offset={0} />
                  </p>
                </LookupArea>
              ) : (
                <StoryComparison draft={slot.draft} final={slot.story} />
              ))}
            {slot.status === "error" && (
              <p className="text-red-600">{slot.message}</p>
            )}
          </div>
        ))}
      </div>

      {pendingAction && (
        <ApiKeyModal
          onSubmit={handleApiKeySubmit}
          onCancel={() => setPendingAction(null)}
        />
      )}
    </PageMain>
  );
}

function errorSlot(err: unknown): StorySlot {
  return {
    status: "error",
    message: err instanceof Error ? err.message : "Something went wrong",
  };
}

function StoryComparison({ draft, final }: { draft: string; final: string }) {
  const parts = diffStory(draft, final);
  const edits = countEdits(parts);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold text-gray-500">
        {edits === 0
          ? "No changes from review"
          : `${edits} ${edits === 1 ? "edit" : "edits"} from review`}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-xs font-semibold text-gray-700">
            First version
          </h3>
          <p className="whitespace-pre-wrap leading-relaxed">
            {parts.map((part, i) =>
              part.added ? null : part.removed ? (
                <span key={i} className="bg-red-100 text-red-800 line-through">
                  {part.value}
                </span>
              ) : (
                <span key={i}>{part.value}</span>
              ),
            )}
          </p>
        </div>
        <div>
          <h3 className="mb-1 text-xs font-semibold text-gray-700">
            Reviewed version
          </h3>
          <p className="whitespace-pre-wrap leading-relaxed">
            {parts.map((part, i) =>
              part.removed ? null : part.added ? (
                <span key={i} className="bg-green-100 text-green-800">
                  {part.value}
                </span>
              ) : (
                <span key={i}>{part.value}</span>
              ),
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

export default StoriesPage;
