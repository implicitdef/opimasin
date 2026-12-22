import { BookOpen, ChevronLeft, RefreshCcw } from "lucide-react";
import type { LookupResult } from "./WordLookupContext";

interface Props {
  /** Null when nothing is looked up: the panel and its tab are then hidden. */
  selectedText: string | null;
  result: LookupResult;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
}

/** Slides in from the left, over the page; collapses to a tab on the edge. */
function WordLookupPanel({
  selectedText,
  result,
  open,
  onOpenChange,
  onRetry,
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
            <div aria-live="polite" className="text-sm">
              {result.status === "loading" && (
                <span className="flex items-center gap-1.5 text-blue-700">
                  <RefreshCcw size={14} className="animate-spin" />
                  Looking it up…
                </span>
              )}
              {result.status === "done" && (
                <p className="leading-relaxed whitespace-pre-wrap text-gray-700">
                  {result.definition}
                </p>
              )}
              {result.status === "error" && (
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
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

export default WordLookupPanel;
