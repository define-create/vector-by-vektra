import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDownIcon, SearchIcon } from "@/components/VectorIcons";

/**
 * Vector's fields (docs/design.md): a field, a box for longer words, a search field and a picker.
 * Every screen outside Enter Match draws its fields with these, so a change to how a field looks
 * is made here.
 */

type Labelled = {
  /** Above the field, never inside it: a placeholder is only a hint. */
  label: ReactNode;
  /** What is wrong, in words. It shows below the field, and screen readers read it with the field. */
  problem?: string | null;
  /** A line below the field that says more about it, in Caption zinc-400. A problem shows in its place. */
  help?: ReactNode;
  /** The screen's spacing only (margins, width), never colours or sizes. */
  className?: string;
};

/** A field's label: 14px medium zinc-300, above it. Also above what stands in for a field, such as a Player once chosen. */
export const FIELD_LABEL = "text-small font-medium text-sub";

/** zinc-900 with a 1px zinc-700 edge, 12px corners and 16px words, so iOS doesn't zoom in. */
const BOX =
  "w-full rounded-control border border-line bg-card px-4 text-base text-ink placeholder:text-meta outline-none disabled:cursor-not-allowed disabled:text-disabled";
/** Typing: a 2px emerald-500 ring. Also on what stands in for a field, such as a code's boxes. */
export const FIELD_TYPING = "focus:border-transparent focus:ring-2 focus:ring-action";
/** A problem: a 2px rose-400 ring, typing or not. */
export const FIELD_PROBLEM = "border-transparent ring-2 ring-rose-400 focus:ring-rose-400";

/** The field's id, its look, and what tells screen readers about a problem. */
function useWiring(id: string | undefined, problem: string | null | undefined, help: ReactNode, describedBy: string | undefined) {
  const made = useId();
  const fieldId = id ?? made;
  const problemId = `${fieldId}-problem`;
  const below = problem ? problemId : help ? `${fieldId}-help` : undefined;
  return {
    fieldId,
    problemId,
    look: problem ? FIELD_PROBLEM : FIELD_TYPING,
    aria: {
      "aria-invalid": problem ? true : undefined,
      "aria-describedby": [describedBy, below].filter(Boolean).join(" ") || undefined,
    },
  };
}

/** The label above, the field, and the problem's reason or the help line below. */
function Frame({ fieldId, problemId, label, hideLabel, problem, help, className, children }: Labelled & {
  fieldId: string;
  problemId: string;
  hideLabel?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={["flex flex-col gap-1.5", className].filter(Boolean).join(" ")}>
      <label htmlFor={fieldId} className={hideLabel ? "sr-only" : FIELD_LABEL}>
        {label}
      </label>
      {children}
      {problem ? (
        <p id={problemId} className="text-caption text-rose-400">
          {problem}
        </p>
      ) : help ? (
        <p id={`${fieldId}-help`} className="text-caption text-meta">
          {help}
        </p>
      ) : null}
    </div>
  );
}

/** A field: 48px tall, its label above it. */
export function Field({ label, problem, help, className, id, "aria-describedby": describedBy, ...rest }: Labelled & Omit<ComponentProps<"input">, "className">) {
  const { fieldId, problemId, look, aria } = useWiring(id, problem, help, describedBy);
  return (
    <Frame fieldId={fieldId} problemId={problemId} label={label} problem={problem} help={help} className={className}>
      <input id={fieldId} {...rest} {...aria} className={`h-12 ${BOX} ${look}`} />
    </Frame>
  );
}

/** A box for longer words, such as a message: a field that grows to the rows it is given. */
export function TextArea({ label, problem, help, className, id, "aria-describedby": describedBy, ...rest }: Labelled & Omit<ComponentProps<"textarea">, "className">) {
  const { fieldId, problemId, look, aria } = useWiring(id, problem, help, describedBy);
  return (
    <Frame fieldId={fieldId} problemId={problemId} label={label} problem={problem} help={help} className={className}>
      <textarea id={fieldId} {...rest} {...aria} className={`min-h-12 resize-none py-3 ${BOX} ${look}`} />
    </Frame>
  );
}

/** A field with the search icon at its start. */
export function SearchField({ label, hideLabel, problem, help, className, id, "aria-describedby": describedBy, ...rest }: Labelled & {
  /** The label for screen readers only, where the screen already shows what the search is for (Admin's Teams, until its review; the Events tab's heading). */
  hideLabel?: boolean;
} & Omit<ComponentProps<"input">, "className">) {
  const { fieldId, problemId, look, aria } = useWiring(id, problem, help, describedBy);
  return (
    <Frame fieldId={fieldId} problemId={problemId} label={label} hideLabel={hideLabel} problem={problem} help={help} className={className}>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-meta" />
        <input id={fieldId} type="text" {...rest} {...aria} className={`h-12 pl-11 ${BOX} ${look}`} />
      </div>
    </Frame>
  );
}

/** A picker, for choosing one of many: it looks like a field, with a chevron at its end. */
export function Picker({ label, problem, help, className, id, "aria-describedby": describedBy, children, ...rest }: Labelled & Omit<ComponentProps<"select">, "className">) {
  const { fieldId, problemId, look, aria } = useWiring(id, problem, help, describedBy);
  return (
    <Frame fieldId={fieldId} problemId={problemId} label={label} problem={problem} help={help} className={className}>
      <div className="relative">
        <select id={fieldId} {...rest} {...aria} className={`h-12 appearance-none pr-11 ${BOX} ${look}`}>
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-meta" />
      </div>
    </Frame>
  );
}
