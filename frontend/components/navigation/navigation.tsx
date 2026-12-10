"use client";

import { useEffect } from "react";
import { flushSaves, hasPendingSaves } from "@/api/planners";

// Index history entries so Back/Forward can flush pending saves before the
// navigation proceeds. Preserve Next's own history metadata.
export function Navigation() {
  useEffect(() => {
    let index = window.history.state?.opleIndex ?? 0;
    let replaying = false;
    const push = window.history.pushState.bind(window.history);
    const replace = window.history.replaceState.bind(window.history);
    replace({ ...window.history.state, opleIndex: index }, "");
    window.history.pushState = (state, unused, url) => {
      push({ ...state, opleIndex: ++index }, unused, url);
    };
    window.history.replaceState = (state, unused, url) => {
      replace({ ...state, opleIndex: index }, unused, url);
    };
    function pop(event: PopStateEvent) {
      if (replaying) return;
      const next = event.state?.opleIndex;
      if (typeof next !== "number") return;
      event.stopImmediatePropagation();
      index = next;
      void flushSaves().then(() => {
        replaying = true;
        window.dispatchEvent(
          new PopStateEvent("popstate", { state: event.state }),
        );
        replaying = false;
      });
    }
    function unload(event: BeforeUnloadEvent) {
      if (!hasPendingSaves()) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("popstate", pop, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.history.pushState = push;
      window.history.replaceState = replace;
      window.removeEventListener("popstate", pop, true);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  return null;
}
