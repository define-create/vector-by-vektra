"use client";

import { useState } from "react";
import ScorePad, { NumberPad } from "./ScorePad";
import Sheet from "./Sheet";

/** The score pad in a sheet; "Other" takes its place, as one sheet can't open over another. */
export default function ScoreSheet({ team, onScore, onClose }: { team: string; onScore: (score: number) => void; onClose: () => void }) {
  const [other, setOther] = useState(false);
  const title = `Score for ${team}`;
  if (other) return <NumberPad title={title} onCancel={() => setOther(false)} onOk={onScore} />;
  return (
    <Sheet title={title} closeLabel="Cancel" onClose={onClose}>
      <ScorePad team={team} onScore={onScore} onOther={() => setOther(true)} />
    </Sheet>
  );
}
