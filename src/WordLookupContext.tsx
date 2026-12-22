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
import { defineSelection } from "./lookup-api";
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

export type LookupResult =
  | { status: "loading" }
  | { status: "done"; definition: string }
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
  const [result, setResult] = useState<LookupResult>({ status: "loading" });
  const [open, setOpen] = useState(false);
  const [askingKey, setAskingKey] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // A lookup belongs to the page it was made on.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      setSelection(null);
      setOpen(false);
      setAskingKey(false);
    };
  }, [pathname]);

  async function request(target: LookupSelection, key: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setResult({ status: "loading" });
    setOpen(true);
    const { areaText, start, end } = target;
    try {
      const definition = await defineSelection(
        selectedText(target),
        {
          before: areaText.slice(Math.max(0, start - CONTEXT_CHARS), start),
          after: areaText.slice(end, end + CONTEXT_CHARS),
        },
        key,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResult({ status: "done", definition });
    } catch (err) {
      if (controller.signal.aborted) return;
      setResult({
        status: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  function lookUp(target: LookupSelection) {
    setSelection(target);
    if (apiKey) {
      void request(target, apiKey);
    } else {
      abortRef.current?.abort();
      setOpen(false);
      setAskingKey(true);
    }
  }

  function handleApiKeySubmit(key: string) {
    setApiKey(key);
    setAskingKey(false);
    if (selection) void request(selection, key);
  }

  return (
    <WordLookupContext.Provider value={{ selection, lookUp }}>
      {children}
      <WordLookupPanel
        selectedText={selection && !askingKey ? selectedText(selection) : null}
        result={result}
        open={open}
        onOpenChange={setOpen}
        onRetry={() => selection && lookUp(selection)}
      />
      {askingKey && (
        <ApiKeyModal
          onSubmit={handleApiKeySubmit}
          onCancel={() => {
            setAskingKey(false);
            setSelection(null);
          }}
        />
      )}
    </WordLookupContext.Provider>
  );
}

export function useWordLookup() {
  const ctx = useContext(WordLookupContext);
  if (!ctx)
    throw new Error("useWordLookup must be used within WordLookupProvider");
  return ctx;
}
