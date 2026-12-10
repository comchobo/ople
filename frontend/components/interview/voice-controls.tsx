import type { LucideIcon } from "lucide-react";
import type { Ref } from "react";

export function VoiceButton({
  label,
  icon: Icon,
  primary,
  disabled,
  onClick,
  ref,
  alignEnd,
}: {
  label: string;
  icon: LucideIcon;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
  alignEnd?: boolean;
}) {
  return (
    <button
      type="button"
      ref={ref}
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      className={`control group relative size-12 p-0 ${primary ? "control-primary" : ""}`}
    >
      <Icon aria-hidden="true" className="size-6" strokeWidth={1.7} />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-10 hidden w-max rounded-lg bg-ink px-2 py-1 text-sm font-medium text-sheet group-hover:block group-focus-visible:block ${alignEnd ? "top-full right-0 mt-1" : "bottom-full left-0 mb-1"}`}
      >
        {label}
      </span>
    </button>
  );
}

export function VoiceStatus({
  icon: Icon,
  title,
  hint,
  recording,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  recording?: boolean;
}) {
  return (
    <>
      <div className="mb-6 flex size-14 items-center justify-center rounded-full bg-paper text-primary">
        <Icon aria-hidden="true" className="size-5" />
      </div>
      <div role="status">
        <h2 className="plan-title">
          {recording && (
            <span
              aria-hidden="true"
              className="mr-2 inline-block size-3 rounded-full bg-danger align-middle"
            />
          )}
          {title}
        </h2>
        <p className="mt-2 text-muted-ink">{hint}</p>
      </div>
    </>
  );
}
