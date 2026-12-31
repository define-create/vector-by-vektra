/**
 * Shared look of the Enter Match screen: button classes and icons. Colours
 * come from the screen's palette in app/globals.css (.enter-screen).
 */

import { SearchIcon } from "@/components/VectorIcons";

export const focus = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--em-act)";

/** Shape shared by the sheets' and the score pad's grid buttons; each kind below adds its own size and colours. */
const tileBase = [
  "block w-full rounded-xl border-2 text-center active:scale-[.97] transition-transform",
  focus,
].join(" ");

const plain = "border-(--em-line) bg-(--em-bg) truncate";

/** The edge and the fill of a tile, row or card (#145). */
export const filled = "border-(--em-edge) bg-(--em-fill)";

/** Name buttons in a sheet's or a review card's three columns. */
export const tile = `${tileBase} ${plain} min-h-12 px-1 py-3 text-[17px] font-semibold`;

const dashed = "border-dashed border-(--em-line) text-[15px] leading-tight font-semibold text-(--em-act-text)";

/** "Search or add" in a review card's three columns. */
export const smallSearchTile = `${tileBase} ${dashed} min-h-12 px-1 py-3`;

/** The 52px name tiles of Steps and Tray, two a row (#145). */
const nameTileBase = [
  "flex min-h-[52px] w-full min-w-0 items-center rounded-[14px] border-2 active:scale-[.97] transition-transform",
  focus,
].join(" ");

/** A name to pick, filled, the name alone and cut short with "…". */
export const NameTile = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button type="button" className={`${nameTileBase} ${filled} px-3.5 text-left text-[17px] font-semibold`} onClick={onClick}>
    <span className="truncate">{name}</span>
  </button>
);

/** The last name tile: search the Club or add a new Player. */
export const SearchTile = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    className={`${nameTileBase} justify-center gap-1.5 border-dashed border-(--em-edge) px-2 text-[16px] font-bold text-(--em-act-text)`}
    onClick={onClick}
  >
    <SearchIcon size={18} />
    Search or add
  </button>
);

/** 0–14 and Other on the score pad, and the number pad's keys: the edge and the fill (#145). */
export const numberTile = `${tileBase} ${filled} truncate min-h-12 py-2.5 text-xl font-semibold`;

/** 11, 15 and 21 on the score pad, and OK on the number pad. */
export const quickTile = `${tileBase} min-h-12 truncate border-(--em-act) bg-(--em-act) py-2.5 text-[21px] font-extrabold text-(--em-act-ink)`;

/** A full-width action button. */
export const primaryButton = [
  "block min-h-14 w-full rounded-2xl bg-(--em-act) py-3 text-center leading-tight text-[19px] font-bold text-(--em-act-ink)",
  focus,
].join(" ");

export const ghostButton = [
  "block min-h-14 w-full rounded-2xl border-2 border-(--em-line) py-3 text-center leading-tight text-[19px] font-bold text-(--em-ink)",
  focus,
].join(" ");

/** A second action beside others: outlined in the action colour (#101). */
export const outlineButton = [
  "block w-full rounded-2xl border-2 border-(--em-act) py-3 text-center text-[17px] font-bold text-(--em-act-text)",
  focus,
].join(" ");

export const offButton =
  "block min-h-14 w-full cursor-default rounded-2xl bg-(--em-soft) py-3 text-center leading-tight text-[19px] font-bold text-(--em-sub)";

/** The same size, for a problem to go and fix, or something to discard. */
export const amberButton = [
  "block min-h-14 w-full rounded-2xl bg-(--em-warn) py-3 text-center leading-tight text-[19px] font-bold text-(--em-warn-ink)",
  focus,
].join(" ");

/** A fix offered inside an amber line. */
export const amberChip = [
  "max-w-full truncate rounded-full bg-(--em-warn-ink) px-3 py-2 font-bold text-(--em-warn)",
  focus,
].join(" ");

/** A text link in the action colour. */
export const textLink = `font-bold text-(--em-act-text) ${focus}`;

/** Beside the heading over the name buttons: opens the Event's Roster. */
export const RosterLink = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className={`${textLink} -my-2 flex-none py-2 text-[15px]`} onClick={onClick}>
    Roster
  </button>
);

/** A row in a sheet's list. */
export const sheetRow = [
  "flex min-h-[50px] w-full items-center justify-between gap-2 rounded-xl border-2 border-(--em-line)",
  "px-3.5 py-3 text-left text-[17px] font-semibold",
  focus,
].join(" ");

/** The search box at the top of a sheet. */
export const searchBox =
  "w-full rounded-xl border-2 border-(--em-line) bg-(--em-bg) p-3 text-[17px] text-(--em-ink) placeholder:text-(--em-sub)";

/** A dashed row that adds something to a sheet's list. */
export const addRow = `${sheetRow} border-dashed text-(--em-act-text)`;

/** Added to a row or name button that is the current choice. */
export const chosen = "!border-(--em-act) text-(--em-act-text)";

/** Small text in a sheet: a row's details, a heading. */
export const smallText = "text-sm font-medium text-(--em-sub)";

export const errorBox = "rounded-xl border-2 border-(--em-lost) px-3 py-2.5 text-[15px] font-semibold";

export const warnBox = "rounded-xl bg-(--em-warn) px-3 py-2.5 text-[15px] font-semibold text-(--em-warn-ink)";

/** A short amber label inside a row, e.g. "Possible duplicate, waiting for an Admin". */
export const warnTag = "rounded-full bg-(--em-warn) px-2 py-0.5 text-xs font-bold text-(--em-warn-ink)";

const svg = { "aria-hidden": true, focusable: false } as const;

export const PinIcon = () => (
  <svg {...svg} viewBox="0 0 16 16" className="h-4 w-4 flex-none">
    <path fill="currentColor" d="M8 1a5 5 0 0 0-5 5c0 3.8 5 9 5 9s5-5.2 5-9a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" />
  </svg>
);

export const PencilIcon = () => (
  <svg {...svg} viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d="M2 14l1-4 8-8 3 3-8 8z" />
  </svg>
);

export const CameraIcon = () => (
  <svg {...svg} viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d="M1.5 5h3l1.5-2h4l1.5 2h3v8.5h-13z" />
    <circle cx="8" cy="9" r="2.3" />
  </svg>
);

/** The Steps layout: one question at a time. */
export const StepsIcon = () => (
  <svg {...svg} viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="2" width="12" height="12" rx="2" />
  </svg>
);

/** The Tray layout: the card on top, a panel at the bottom. */
export const TrayIcon = () => (
  <svg {...svg} viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="2" width="12" height="12" rx="2" />
    <path d="M2 9h12" />
  </svg>
);

export const SunIcon = () => (
  <svg {...svg} viewBox="0 0 20 20" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="10" cy="10" r="3.5" />
    <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M4 16l1.4-1.4M14.6 5.4L16 4" />
  </svg>
);

export const MoonIcon = () => (
  <svg {...svg} viewBox="0 0 20 20" className="h-[19px] w-[19px]" fill="currentColor">
    <path d="M16.5 12.8A7 7 0 0 1 7.2 3.5a7 7 0 1 0 9.3 9.3z" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...svg} viewBox="0 0 24 24" className="h-[52px] w-[52px]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
