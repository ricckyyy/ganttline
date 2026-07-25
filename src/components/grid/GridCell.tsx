import { useEffect, useRef, useState } from "react";

interface Props {
  value: string;
  initialText?: string;
  onCommit(text: string, move: "down" | "right" | "none"): void;
  onCancel(): void;
}

/** 編集中セルの入力欄。initialTextがあればその文字から入力開始(Excelの上書き入力)。 */
export function CellEditor({ value, initialText, onCommit, onCancel }: Props) {
  const [text, setText] = useState(initialText ?? value);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    if (initialText === undefined) ref.current?.select();
  }, [initialText]);

  const commit = (move: "down" | "right" | "none") => {
    if (done.current) return;
    done.current = true;
    onCommit(text, move);
  };

  return (
    <input
      ref={ref}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit("down");
        else if (e.key === "Tab") {
          e.preventDefault();
          commit("right");
        } else if (e.key === "Escape") {
          done.current = true;
          onCancel();
        }
      }}
      onBlur={() => commit("none")}
    />
  );
}
