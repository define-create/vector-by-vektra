// The lines of Enter Match above the question: the top line, Recording for,
// the Match so far, and the question itself.

import type { ReactNode } from "react";
import { isFixed, type Draft, type RecordingFor } from "@/lib/enter/draft";
import type { Layout, Scheme } from "@/lib/enter/device-prefs";
import { matchesText } from "@/lib/enter/review";
import { filled } from "@/components/enter/match/ui";
import { layoutName } from "@/components/enter/match/LayoutSheet";
import { SegmentedChoice } from "@/components/Segmented";
import {
  ChevronDownIcon,
  HistoryIcon,
  KeyboardIcon,
  LayoutBottombarIcon,
  MapPinIcon,
  MoonIcon,
  SunIcon,
} from "@/components/VectorIcons";

/** A round button of the top line: 40px, the edge and the fill, an icon only, named for screen readers. */
function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`relative grid h-10 w-10 flex-none place-items-center rounded-full border-2 ${filled}`}
    >
      {children}
    </button>
  );
}

/** One row that never wraps: the Event, then Today's Matches, Layout, Type a round, and light or dark (#146). */
export function TopLine({
  event,
  todayCount,
  scheme,
  layout,
  onEvent,
  onToday,
  onLayout,
  onType,
  onScheme,
}: {
  /** Null for No Event, undefined while the default is loading. */
  event: string | null | undefined;
  /** How many Matches you recorded today under the Event: null until known. */
  todayCount: number | null;
  scheme: Scheme;
  layout: Layout;
  onEvent: () => void;
  onToday: () => void;
  onLayout: () => void;
  onType: () => void;
  onScheme: () => void;
}) {
  const eventText = event === undefined ? "…" : (event ?? "No Event");
  return (
    <div className="flex min-h-10 items-center gap-2">
      <button
        type="button"
        onClick={onEvent}
        aria-label={`Event: ${eventText}. Change Event`}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-[15px] font-semibold whitespace-nowrap"
      >
        <MapPinIcon size={18} className="flex-none" />
        <span className="truncate">{eventText}</span>
        <ChevronDownIcon size={16} className="flex-none" />
      </button>
      <RoundButton label={todayCount ? `${matchesText(todayCount)} today. See them` : "Today's Matches"} onClick={onToday}>
        <HistoryIcon />
        {!!todayCount && (
          <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-(--em-bg) bg-emerald-500 px-1 text-[13px] leading-none font-extrabold text-zinc-950">
            {todayCount}
          </span>
        )}
      </RoundButton>
      <RoundButton label={`Layout: ${layoutName(layout)}. Pick a layout`} onClick={onLayout}>
        <LayoutBottombarIcon />
      </RoundButton>
      <RoundButton label="Type a round" onClick={onType}>
        <KeyboardIcon />
      </RoundButton>
      <RoundButton label={scheme === "dark" ? "Switch to light" : "Switch to dark"} onClick={onScheme}>
        {scheme === "dark" ? <SunIcon /> : <MoonIcon />}
      </RoundButton>
    </div>
  );
}

const RECORDING_FOR = [
  { value: "me", label: "Me" },
  { value: "others", label: "Others" },
] as const satisfies readonly { value: RecordingFor; label: string }[];

/** For a Club's Scorekeepers and Admins, under the top line: Me or Others, as the segmented control. */
export function RecordingForLine({ value, onChange }: { value: RecordingFor; onChange: (v: RecordingFor) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[15px] font-semibold">Recording for</span>
      <SegmentedChoice label="Recording for" options={RECORDING_FOR} value={value} onChange={onChange} />
    </div>
  );
}

/** "Sam & ? vs ? & ?": the Match so far. Tapping a filled name clears it. */
export function SummaryLine({ draft, onClear }: { draft: Draft; onClear: (slot: number) => void }) {
  const name = (slot: number) => {
    const p = draft.slots[slot];
    if (!p) return <i className="text-(--em-act-text) not-italic">?</i>;
    if (isFixed(draft, slot)) return <span>{p.name}</span>;
    return (
      <button type="button" className="underline underline-offset-3" aria-label={`Clear ${p.name}`} onClick={() => onClear(slot)}>
        {p.name}
      </button>
    );
  };
  return (
    <div
      data-testid="match-summary"
      className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-[18px] border-2 ${filled} px-3 py-1.5 text-[15px] font-semibold`}
    >
      {name(0)}&amp;{name(1)}
      <span className="font-medium text-(--em-sub)">vs</span>
      {name(2)}&amp;{name(3)}
    </div>
  );
}

/**
 * Steps' question, slightly smaller on a narrow phone, so "Who's your partner?" fits on one line
 * beside its action; under a court (#151), 21px, so the court fits above it.
 */
export function Question({
  text,
  hint,
  action,
  onCourt = false,
}: {
  text: string;
  hint: React.ReactNode;
  action?: React.ReactNode;
  onCourt?: boolean;
}) {
  return (
    <>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <h2
          className={
            onCourt
              ? "text-[21px] leading-[1.15] font-extrabold"
              : "text-[26px] min-[390px]:text-[28px] leading-[1.1] font-extrabold tracking-tight"
          }
        >
          {text}
        </h2>
        {action}
      </div>
      {hint && <p className="-mt-1 text-[15px] text-(--em-sub)">{hint}</p>}
    </>
  );
}
