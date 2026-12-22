import { RefreshCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ApiKeyModal from "./ApiKeyModal";
import { useApiKey } from "./CredentialsContext";
import { LookupArea, LookupWords } from "./LookupText";
import PageMain from "./PageMain";
import YellowDescription from "./YellowDescription";
import { playCorrectSound } from "./sound";
import {
  DEFAULT_STORY_MODEL,
  STORY_MODELS,
  type StoryModel,
} from "./story-api";
import type { VocabPair } from "./types";
import { usePersistedState } from "./usePersistedState";
import { writeVocabText, type TextSegment } from "./vocab-texts-api";
import { parseVocabPaste } from "./vocabIngest";

/** How many texts are being written at the same time. */
const CONCURRENCY = 4;

type TextSlot = { item: VocabPair } & (
  | { status: "loading"; phase: "waiting" | "writing" }
  | { status: "done"; segments: TextSegment[] }
  | { status: "error"; message: string }
);

function VocabTextsPage() {
  const { apiKey, setApiKey } = useApiKey();
  const [input, setInput] = usePersistedState("opimasin-vocab-texts-input", "");
  const [storedModel, setModel] = usePersistedState<string>(
    "opimasin-vocab-texts-model",
    DEFAULT_STORY_MODEL,
  );
  // The stored value may come from an older version with different options.
  const model: StoryModel =
    STORY_MODELS.find((m) => m.id === storedModel)?.id ?? DEFAULT_STORY_MODEL;
  const [slots, setSlots] = usePersistedState<TextSlot[]>(
    "opimasin-vocab-texts-results",
    [],
  );
  // Indices of the cards whose definition is shown.
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [pendingAction, setPendingAction] = useState<
    ((key: string) => void) | null
  >(null);

  // Lets the generation stop once the page is left.
  const mountedRef = useRef(false);
  // Set when a full generation starts, so the sound plays once it settles.
  const generatingRef = useRef(false);

  // Calls still in flight when the page was left are lost: turn their slots
  // into errors, so they can be retried.
  useEffect(() => {
    mountedRef.current = true;
    setSlots((prev) =>
      prev.map((s) =>
        s.status === "loading"
          ? { item: s.item, status: "error", message: "Interrupted." }
          : s,
      ),
    );
    return () => {
      mountedRef.current = false;
    };
  }, [setSlots]);

  const items = parseVocabPaste(input) ?? [];
  const isLoading = slots.some((s) => s.status === "loading");
  const doneCount = slots.filter((s) => s.status === "done").length;

  useEffect(() => {
    if (!generatingRef.current || isLoading) return;
    generatingRef.current = false;
    if (doneCount > 0) playCorrectSound();
  }, [isLoading, doneCount]);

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

  function updateSlot(index: number, slot: TextSlot) {
    setSlots((prev) => prev.map((s, i) => (i === index ? slot : s)));
  }

  async function generateSlot(index: number, item: VocabPair, key: string) {
    updateSlot(index, { item, status: "loading", phase: "writing" });
    try {
      const segments = await writeVocabText(item, model, key);
      if (mountedRef.current)
        updateSlot(index, { item, status: "done", segments });
    } catch (err) {
      if (mountedRef.current) {
        updateSlot(index, {
          item,
          status: "error",
          message: err instanceof Error ? err.message : "Something went wrong",
        });
      }
    }
  }

  async function runGeneration(key: string) {
    const batch = items;
    generatingRef.current = true;
    setRevealed(new Set());
    setSlots(
      batch.map((item) => ({ item, status: "loading", phase: "waiting" })),
    );
    let next = 0;
    async function worker() {
      while (mountedRef.current && next < batch.length) {
        const i = next++;
        await generateSlot(i, batch[i], key);
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, batch.length) }, worker),
    );
  }

  function retry(index: number) {
    const slot = slots[index];
    withApiKey((key) => void generateSlot(index, slot.item, key));
  }

  function toggleRevealed(index: number) {
    setRevealed((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(index)) nextSet.delete(index);
      else nextSet.add(index);
      return nextSet;
    });
  }

  return (
    <PageMain gap={4}>
      <YellowDescription>
        Paste a vocabulary list (Estonian, then a tab, then the definition, one
        per line, e.g. copied from a spreadsheet). For each word or expression,
        the AI writes a tiny text of exactly 3 sentences that uses it, in a
        style that fits the word (spoken or formal). Click the highlighted word
        to see its definition. Click any other word, or drag over several, to
        get a definition from the AI.
      </YellowDescription>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="vocab-texts-input"
          className="text-sm font-semibold text-gray-700"
        >
          Vocabulary list
        </label>
        <textarea
          id="vocab-texts-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
          rows={8}
          placeholder={"koer\tdog\nmeelde jätma\tto remember, memorize"}
          className="w-full border-2 border-black rounded-md p-2 text-sm bg-slate-100 font-mono"
        />
        <p className="text-xs text-gray-500">
          {input.trim() === ""
            ? "One word per line: Estonian, tab, definition."
            : items.length === 0
              ? "No word found: each line needs a tab between the Estonian and the definition."
              : `${items.length} ${items.length === 1 ? "word" : "words"}`}
        </p>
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
        <button
          onClick={() => withApiKey(runGeneration)}
          disabled={isLoading || items.length === 0}
          className="flex items-center gap-1.5 bg-blue-700 text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-blue-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isLoading && <RefreshCcw size={14} className="animate-spin" />}
          Generate texts
        </button>
      </div>

      {slots.length > 0 && (
        <h2 className="text-sm font-semibold text-gray-700">
          {doneCount} / {slots.length} texts
        </h2>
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
                {slot.phase === "waiting" ? "Waiting…" : "Writing…"}
              </span>
            )}
            {slot.status === "error" && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-red-600">
                  <span className="font-semibold">{slot.item.estonian}</span>:{" "}
                  {slot.message}
                </p>
                <button
                  onClick={() => retry(i)}
                  className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <RefreshCcw size={14} />
                  Retry
                </button>
              </div>
            )}
            {slot.status === "done" && (
              <>
                <VocabText
                  id={`vocab-text-${i}`}
                  segments={slot.segments}
                  onTargetClick={() => toggleRevealed(i)}
                />
                {revealed.has(i) && (
                  <p className="mt-2 border-t border-gray-300 pt-2 text-gray-700">
                    <span className="font-semibold">{slot.item.estonian}</span>{" "}
                    — {slot.item.english}
                  </p>
                )}
              </>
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

/** A generated text; clicking its target word calls `onTargetClick`. */
function VocabText({
  id,
  segments,
  onTargetClick,
}: {
  id: string;
  segments: TextSegment[];
  onTargetClick: () => void;
}) {
  let position = 0;
  const placed = segments.map((seg) => {
    const offset = position;
    position += seg.text.length;
    return { ...seg, offset };
  });

  return (
    <LookupArea id={id} text={segments.map((s) => s.text).join("")}>
      <p className="leading-relaxed whitespace-pre-wrap">
        {placed.map((seg) =>
          seg.highlight ? (
            <button
              key={seg.offset}
              data-lookup-skip-click
              onClick={onTargetClick}
              className="bg-yellow-200 font-semibold rounded px-0.5 cursor-pointer hover:bg-yellow-300"
            >
              <LookupWords text={seg.text} offset={seg.offset} />
            </button>
          ) : (
            <LookupWords key={seg.offset} text={seg.text} offset={seg.offset} />
          ),
        )}
      </p>
    </LookupArea>
  );
}

export default VocabTextsPage;
