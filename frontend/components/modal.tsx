"use client";

import { type ReactNode, type RefObject, useEffect, useRef } from "react";

export function Modal({
  title,
  close,
  children,
  closeDisabled = false,
  returnFocusRef,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  closeDisabled?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => {
      (returnFocusRef?.current ?? previous)?.focus();
    };
  }, [returnFocusRef]);
  return (
    <dialog
      ref={ref}
      className="m-auto max-h-[calc(100dvh_-_32px)] w-[560px] max-w-[calc(100%_-_32px)] overscroll-contain rounded-xl border border-control-border bg-sheet p-0 text-ink backdrop:bg-ink/35"
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          if (!closeDisabled) close();
        }
      }}
      onClick={(event) => {
        if (!closeDisabled && event.target === event.currentTarget) close();
      }}
      aria-label={title}
    >
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="plan-title">{title}</h2>
          <button
            type="button"
            className="control size-11 shrink-0 p-0"
            disabled={closeDisabled}
            onClick={close}
            aria-label="닫기"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
