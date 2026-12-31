"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import { numberTile, quickTile } from "./ui";

/**
 * One tap per score: 11, 15 and 21 large, then 0–14. "Other" opens an
 * on-screen number pad, so the phone keyboard never opens for a score. Inside
 * a sheet, pass `onOther` and show the number pad in its place.
 */
export default function ScorePad({
  team,
  onScore,
  onOther,
}: {
  team: string;
  onScore: (score: number) => void;
  onOther?: () => void;
}) {
  const [otherOpen, setOtherOpen] = useState(false);

  return (
    <>
      <div className="grid grid-cols-4 gap-[7px]">
        {[11, 15, 21].map((v) => (
          <button key={v} type="button" className={quickTile} onClick={() => onScore(v)}>
            {v}
          </button>
        ))}
        <button type="button" className={numberTile} onClick={onOther ?? (() => setOtherOpen(true))}>
          Other
        </button>
      </div>
      <div className="grid grid-cols-5 gap-[7px]">
        {Array.from({ length: 15 }, (_, v) => (
          <button key={v} type="button" className={numberTile} onClick={() => onScore(v)}>
            {v}
          </button>
        ))}
      </div>
      {otherOpen && (
        <NumberPad
          title={`Score for ${team}`}
          onCancel={() => setOtherOpen(false)}
          onOk={(v) => {
            setOtherOpen(false);
            onScore(v);
          }}
        />
      )}
    </>
  );
}

export function NumberPad({ title, onCancel, onOk }: { title: string; onCancel: () => void; onOk: (v: number) => void }) {
  const [digits, setDigits] = useState("");
  const press = (key: string) => {
    if (key === "⌫") setDigits((d) => d.slice(0, -1));
    else if (key === "OK") {
      if (digits !== "") onOk(Number(digits));
    } else setDigits((d) => (d.length < 2 ? d + key : d));
  };

  return (
    <Sheet title={title} closeLabel="Cancel" onClose={onCancel}>
      <div
        role="status"
        aria-label="Score"
        className="rounded-xl border-2 border-(--em-edge) bg-(--em-fill) p-1.5 text-center text-5xl font-extrabold"
      >
        {digits || "–"}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"].map((k) => (
          <button
            key={k}
            type="button"
            aria-label={k === "⌫" ? "Delete" : undefined}
            className={k === "OK" ? quickTile : numberTile}
            onClick={() => press(k)}
          >
            {k}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
