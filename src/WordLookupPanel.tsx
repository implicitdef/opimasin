import { BookOpen, ChevronLeft, RefreshCcw } from "lucide-react";
import type { ReactNode } from "react";
import type { WordEntry } from "./lookup-api";
import type { LookupResult } from "./WordLookupContext";

interface Props {
  /** Null when nothing is looked up: the panel and its tab are then hidden. */
  selectedText: string | null;
  /** Set when a single word is looked up. */
  wordResult: LookupResult<WordEntry[]> | null;
  /** Null until a translation in context is requested. */
  contextResult: LookupResult<string> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestWord: () => void;
  onRequestInContext: () => void;
}

/** Slides in from the left, over the page; collapses to a tab on the edge. */
function WordLookupPanel({
  selectedText,
  wordResult,
  contextResult,
  open,
  onOpenChange,
  onRequestWord,
  onRequestInContext,
}: Props) {
  const visible = open && selectedText !== null;

  return (
    <>
      {selectedText !== null && !open && (
        <button
          onClick={() => onOpenChange(true)}
          title="Show definition"
          aria-label="Show definition"
          className="fixed left-0 top-1/2 z-20 -translate-y-1/2 rounded-r-lg border border-l-0 border-gray-300 bg-white px-1.5 py-4 text-blue-700 shadow-lg transition-colors hover:bg-blue-50"
        >
          <BookOpen size={18} />
        </button>
      )}
      <aside
        aria-label="Definition"
        inert={!visible}
        className={`fixed inset-y-0 left-0 z-20 flex w-80 max-w-[85vw] flex-col border-r border-gray-300 bg-white shadow-xl transition-transform duration-200 ${
          visible ? "translate-x-0" : "-translate-x-[110%]"
        }`}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-blue-700">
            <BookOpen size={16} />
            Definition
          </h2>
          <button
            onClick={() => onOpenChange(false)}
            title="Collapse"
            aria-label="Collapse"
            className="text-gray-400 transition-colors hover:text-gray-700"
          >
            <ChevronLeft size={20} />
          </button>
        </div>
        {selectedText !== null && (
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
            <p className="text-lg font-semibold break-words text-gray-900">
              {selectedText}
            </p>
            <div aria-live="polite" className="flex flex-col gap-4 text-sm">
              {wordResult && (
                <ResultView result={wordResult} onRetry={onRequestWord}>
                  {(entries) => <WordEntries entries={entries} />}
                </ResultView>
              )}
              {wordResult && !contextResult && (
                <button
                  onClick={onRequestInContext}
                  disabled={wordResult.status === "loading"}
                  className="self-start rounded-lg border border-blue-700 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Get translation in context
                </button>
              )}
              {contextResult && (
                <section
                  className={
                    wordResult ? "border-t border-gray-200 pt-3" : undefined
                  }
                >
                  {wordResult && (
                    <h3 className="mb-1 text-xs font-semibold text-gray-500">
                      In this context
                    </h3>
                  )}
                  <ResultView
                    result={contextResult}
                    onRetry={onRequestInContext}
                  >
                    {(definition) => (
                      <p className="leading-relaxed whitespace-pre-wrap text-gray-700">
                        {definition}
                      </p>
                    )}
                  </ResultView>
                </section>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

/** Shows a request's loading and error states, or its value once done. */
function ResultView<T>({
  result,
  onRetry,
  children,
}: {
  result: LookupResult<T>;
  onRetry: () => void;
  children: (value: T) => ReactNode;
}) {
  if (result.status === "done") return children(result.value);
  if (result.status === "loading") {
    return (
      <span className="flex items-center gap-1.5 text-blue-700">
        <RefreshCcw size={14} className="animate-spin" />
        Looking it up…
      </span>
    );
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="break-words text-red-600">{result.message}</p>
      <button
        onClick={onRetry}
        className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50"
      >
        <RefreshCcw size={14} />
        Retry
      </button>
    </div>
  );
}

function WordEntries({ entries }: { entries: WordEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-gray-500">No base form found for this word.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {entries.map((entry, i) => (
        <li key={i} className="rounded-lg border border-gray-200 p-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-base font-semibold break-words text-blue-800">
              {entry.baseForm}
            </span>
            <span className="text-xs text-gray-500">{entry.partOfSpeech}</span>
            {entry.register && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
                {entry.register}
              </span>
            )}
          </div>
          <ul className="mt-1 list-disc pl-5 leading-relaxed text-gray-700">
            {entry.translations.map((translation, j) => (
              <li key={j}>{translation}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export default WordLookupPanel;
