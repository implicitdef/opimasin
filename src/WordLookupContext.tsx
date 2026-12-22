import { useLocation } from "@tanstack/react-router";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import ApiKeyModal from "./ApiKeyModal";
import { useApiKey } from "./CredentialsContext";
import {
  cachedDefinition,
  cachedWord,
  defineSelection,
  lookUpWord,
  type WordEntry,
} from "./lookup-api";
import { isSingleWord } from "./lookupTokens";
import WordLookupPanel from "./WordLookupPanel";

/** How much text around the selection is sent along, on each side. */
const CONTEXT_CHARS = 500;

/** A range of characters within the full text of a LookupArea. */
export interface LookupSelection {
  areaId: string;
  areaText: string;
  start: number;
  end: number;
}

export type LookupResult<T> =
  | { status: "loading" }
  | { status: "done"; value: T }
  | { status: "error"; message: string };

interface WordLookupContextValue {
  selection: LookupSelection | null;
  lookUp: (selection: LookupSelection) => void;
}

const WordLookupContext = createContext<WordLookupContextValue | null>(null);

function selectedText({ areaText, start, end }: LookupSelection): string {
  return areaText.slice(start, end).replace(/\s+/g, " ");
}

/**
 * Holds the current word lookup and shows its panel. Any text rendered with
 * LookupArea / LookupWords below this provider can be looked up.
 */
export function WordLookupProvider({ children }: { children: ReactNode }) {
  const { apiKey, setApiKey } = useApiKey();
  const { pathname } = useLocation();
  const [selection, setSelection] = useState<LookupSelection | null>(null);
  // Base forms and translations, for single words only.
  const [wordResult, setWordResult] = useState<LookupResult<
    WordEntry[]
  > | null>(null);
  // Free-form translation in context: right away for several words, only on
  // request for a single one.
  const [contextResult, setContextResult] =
    useState<LookupResult<string> | null>(null);
  const [open, setOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    ((key: string) => void) | null
  >(null);
  // Shared by all the requests about the current selection.
  const abortRef = useRef<AbortController | null>(null);

  // A lookup belongs to the page it was made on.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      setSelection(null);
      setWordResult(null);
      setContextResult(null);
      setOpen(false);
      setPendingAction(null);
    };
  }, [pathname]);

  function withApiKey(action: (key: string) => void) {
    if (apiKey) {
      action(apiKey);
    } else {
      setPendingAction(() => action);
    }
  }

  function requestWord(target: LookupSelection) {
    const word = selectedText(target);
    const cached = cachedWord(word);
    if (cached) {
      setOpen(true);
      setWordResult({ status: "done", value: cached });
      return;
    }
    withApiKey((key) => {
      setOpen(true);
      void track(setWordResult, abortRef.current, (signal) =>
        lookUpWord(word, key, signal),
      );
    });
  }

  function requestInContext(target: LookupSelection) {
    const { areaText, start, end } = target;
    const text = selectedText(target);
    const context = {
      before: areaText.slice(Math.max(0, start - CONTEXT_CHARS), start),
      after: areaText.slice(end, end + CONTEXT_CHARS),
    };
    const cached = cachedDefinition(text, context);
    if (cached !== undefined) {
      setOpen(true);
      setContextResult({ status: "done", value: cached });
      return;
    }
    withApiKey((key) => {
      setOpen(true);
      void track(setContextResult, abortRef.current, (signal) =>
        defineSelection(text, context, key, signal),
      );
    });
  }

  function lookUp(target: LookupSelection) {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    setSelection(target);
    setWordResult(null);
    setContextResult(null);
    if (isSingleWord(selectedText(target))) {
      requestWord(target);
    } else {
      requestInContext(target);
    }
  }

  function handleApiKeySubmit(key: string) {
    setApiKey(key);
    const action = pendingAction;
    setPendingAction(null);
    action?.(key);
  }

  const hasResult = wordResult !== null || contextResult !== null;

  return (
    <WordLookupContext.Provider value={{ selection, lookUp }}>
      {children}
      <WordLookupPanel
        selectedText={selection && hasResult ? selectedText(selection) : null}
        wordResult={wordResult}
        contextResult={contextResult}
        open={open}
        onOpenChange={setOpen}
        onRequestWord={() => selection && requestWord(selection)}
        onRequestInContext={() => selection && requestInContext(selection)}
      />
      {pendingAction && (
        <ApiKeyModal
          onSubmit={handleApiKeySubmit}
          onCancel={() => {
            setPendingAction(null);
            if (!hasResult) setSelection(null);
          }}
        />
      )}
    </WordLookupContext.Provider>
  );
}

/** Runs a request and reports its progress, unless it gets aborted. */
async function track<T>(
  report: (result: LookupResult<T>) => void,
  controller: AbortController | null,
  run: (signal: AbortSignal) => Promise<T>,
) {
  if (!controller) return;
  const { signal } = controller;
  report({ status: "loading" });
  try {
    const value = await run(signal);
    if (!signal.aborted) report({ status: "done", value });
  } catch (err) {
    if (signal.aborted) return;
    report({
      status: "error",
      message: err instanceof Error ? err.message : "Something went wrong",
    });
  }
}

export function useWordLookup() {
  const ctx = useContext(WordLookupContext);
  if (!ctx)
    throw new Error("useWordLookup must be used within WordLookupProvider");
  return ctx;
}
