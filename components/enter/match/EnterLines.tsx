// The lines of Enter Match above the question: the top line, Recording for,
// the Match so far, and the question itself.

import { isFixed, type Draft, type RecordingFor } from "@/lib/enter/draft";
import type { Layout, Scheme } from "@/lib/enter/device-prefs";
import { CameraIcon, MoonIcon, PencilIcon, PinIcon, StepsIcon, SunIcon, TrayIcon } from "@/components/enter/match/ui";


/** One row that never wraps: the Event, the Steps/Tray pill, Type-or-photo, and light/dark. */
export function TopLine({
  event,
  scheme,
  layout,
  onEvent,
  onLayout,
  onType,
  onScheme,
}: {
  /** Null for No Event, undefined while the default is loading. */
  event: string | null | undefined;
  scheme: Scheme;
  layout: Layout;
  onEvent: () => void;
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
        <PinIcon />
        <span className="truncate">{eventText}</span>
        <span aria-hidden="true">▾</span>
      </button>
      <button
        type="button"
        onClick={onLayout}
        aria-label={layout === "steps" ? "Layout: Steps. Switch to Tray" : "Layout: Tray. Switch to Steps"}
        className="inline-flex flex-none items-center gap-[5px] rounded-full border-2 border-(--em-line) px-2.5 py-1.5 text-[13px] font-semibold whitespace-nowrap"
      >
        {layout === "steps" ? <StepsIcon /> : <TrayIcon />}
        {layout === "steps" ? "Steps" : "Tray"}
      </button>
      <button
        type="button"
        onClick={onType}
        aria-label="Type or photo a round"
        className="inline-flex flex-none items-center gap-1.5 rounded-full border-2 border-(--em-line) px-2.5 py-1.5"
      >
        <PencilIcon />
        <CameraIcon />
      </button>
      <button
        type="button"
        onClick={onScheme}
        aria-label={scheme === "dark" ? "Switch to light" : "Switch to dark"}
        className="grid h-[38px] w-[38px] flex-none place-items-center rounded-full border-2 border-(--em-line)"
      >
        {scheme === "dark" ? <SunIcon /> : <MoonIcon />}
      </button>
    </div>
  );
}

export function RecordingForLine({ value, onChange }: { value: RecordingFor; onChange: (v: RecordingFor) => void }) {
  const option = (v: RecordingFor, label: string) => (
    <button
      type="button"
      aria-pressed={value === v}
      onClick={() => value !== v && onChange(v)}
      className={["px-4 py-1.5 font-bold", value === v ? "bg-(--em-ink) text-(--em-bg)" : ""].join(" ")}
    >
      {label}
    </button>
  );
  return (
    <div className="flex items-center justify-between gap-2 text-[15px] font-semibold">
      <span>Recording for</span>
      <div role="group" aria-label="Recording for" className="inline-flex overflow-hidden rounded-xl border-2 border-(--em-line)">
        {option("me", "Me")}
        {option("others", "Others")}
      </div>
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
      className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-[18px] border-2 border-(--em-edge) bg-(--em-fill) px-3 py-1.5 text-[15px] font-semibold"
    >
      {name(0)}&amp;{name(1)}
      <span className="font-medium text-(--em-sub)">vs</span>
      {name(2)}&amp;{name(3)}
    </div>
  );
}

/** Slightly smaller on a narrow phone, so "Who's your partner?" fits on one line beside its action. */
export function Question({ text, hint, action }: { text: string; hint: React.ReactNode; action?: React.ReactNode }) {
  return (
    <>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <h2 className="text-[26px] min-[390px]:text-[28px] leading-[1.1] font-extrabold tracking-tight">{text}</h2>
        {action}
      </div>
      {hint && <p className="-mt-1 text-[15px] text-(--em-sub)">{hint}</p>}
    </>
  );
}
