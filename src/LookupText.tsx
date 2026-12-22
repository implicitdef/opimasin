import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useWordLookup } from "./WordLookupContext";

interface Range {
  start: number;
  end: number;
}

/** Pointer travel (px) from which a press counts as a drag, not a click. */
const DRAG_THRESHOLD = 5;

const WORD_PATTERN = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

const HighlightContext = createContext<Range | null>(null);

function wordRangeAt(area: HTMLElement, x: number, y: number): Range | null {
  const word = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-lookup-start]");
  if (!word || !area.contains(word)) return null;
  return {
    start: Number(word.dataset.lookupStart),
    end: Number(word.dataset.lookupEnd),
  };
}

/**
 * Makes the LookupWords inside it selectable, by clicking a word or dragging
 * over several, to get a definition of the selection as a whole.
 *
 * `text` is the full text of the area. The rendered LookupWords may be only
 * parts of it, each placed by its offset, and may change during a drag.
 *
 * An element marked `data-lookup-skip-click` keeps its plain clicks: only
 * drags over it are lookups.
 */
export function LookupArea({
  id,
  text,
  children,
}: {
  id: string;
  text: string;
  children: ReactNode;
}) {
  const { selection, lookUp } = useWordLookup();
  const areaRef = useRef<HTMLDivElement>(null);
  const [dragRange, setDragRange] = useState<Range | null>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => () => stopDragRef.current?.(), []);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    stopDragRef.current?.();
    suppressClickRef.current = false;

    const { clientX, clientY, pointerId } = e;
    const skipClick =
      (e.target as Element).closest("[data-lookup-skip-click]") !== null;
    let moved = false;
    // The word the drag started on, and the range from there to the pointer.
    let anchor: Range | null = null;
    let range: Range | null = null;

    function extendTo(x: number, y: number) {
      const word = areaRef.current && wordRangeAt(areaRef.current, x, y);
      if (!word) return;
      anchor ??= word;
      range = {
        start: Math.min(anchor.start, word.start),
        end: Math.max(anchor.end, word.end),
      };
      if (moved || !skipClick) setDragRange(range);
    }

    function handleMove(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      if (
        Math.hypot(ev.clientX - clientX, ev.clientY - clientY) >= DRAG_THRESHOLD
      ) {
        moved = true;
      }
      if (moved) extendTo(ev.clientX, ev.clientY);
    }

    function handleUp(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      stop();
      if (!range || (skipClick && !moved)) return;
      suppressClickRef.current = moved;
      lookUp({ areaId: id, areaText: text, ...range });
    }

    function handleCancel(ev: PointerEvent) {
      if (ev.pointerId === pointerId) stop();
    }

    // On window, because the pressed word may be unmounted during the drag.
    function stop() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      stopDragRef.current = null;
      setDragRange(null);
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    stopDragRef.current = stop;
    extendTo(clientX, clientY);
  }

  function handleClickCapture(e: React.MouseEvent) {
    // detail is 0 for clicks made with the keyboard.
    if (suppressClickRef.current && e.detail !== 0) e.stopPropagation();
    suppressClickRef.current = false;
  }

  const selected =
    selection?.areaId === id && selection.areaText === text ? selection : null;

  return (
    <HighlightContext.Provider value={dragRange ?? selected}>
      <div
        ref={areaRef}
        onPointerDown={handlePointerDown}
        onClickCapture={handleClickCapture}
        className="select-none"
      >
        {children}
      </div>
    </HighlightContext.Provider>
  );
}

/** Text whose words can be looked up; `offset` is its place in the area text. */
export function LookupWords({
  text,
  offset,
}: {
  text: string;
  offset: number;
}) {
  const highlight = useContext(HighlightContext);
  const tokens = useMemo(() => tokenize(text), [text]);

  return tokens.map((token) => {
    const start = offset + token.start;
    const end = start + token.text.length;
    const highlighted =
      highlight !== null && start >= highlight.start && end <= highlight.end;
    const background = highlighted ? "bg-sky-200 text-gray-900" : "";
    return token.isWord ? (
      <span
        key={token.start}
        data-lookup-start={start}
        data-lookup-end={end}
        className={`cursor-pointer ${background || "hover:bg-sky-100"}`}
      >
        {token.text}
      </span>
    ) : (
      <span key={token.start} className={background}>
        {token.text}
      </span>
    );
  });
}

interface Token {
  text: string;
  start: number;
  isWord: boolean;
}

/** Splits a text into words and what's between them, losing nothing. */
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of text.matchAll(WORD_PATTERN)) {
    if (match.index > position) {
      tokens.push({
        text: text.slice(position, match.index),
        start: position,
        isWord: false,
      });
    }
    tokens.push({ text: match[0], start: match.index, isWord: true });
    position = match.index + match[0].length;
  }
  if (position < text.length) {
    tokens.push({ text: text.slice(position), start: position, isWord: false });
  }
  return tokens;
}
