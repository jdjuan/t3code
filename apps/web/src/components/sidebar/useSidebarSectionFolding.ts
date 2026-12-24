import { matchesKeybindingShortcut, parseKeybindingShortcut } from "@t3tools/shared/keybindings";
import * as Schema from "effect/Schema";
import { useEffect } from "react";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useStableCallback } from "../../hooks/useStableCallback";

const FOLD_SECTIONS_SHORTCUT = parseKeybindingShortcut("mod+alt+s")!;
const ACTIVE_SECTION_EXPANDED_KEY = "t3code:sidebar:active-expanded";
const REOPEN_SECTIONS_KEY = "t3code:sidebar:reopen-sections";
const SectionNames = Schema.Array(Schema.String);
const NO_SECTION_NAMES: readonly string[] = [];

export function useActiveSectionExpanded() {
  const [expanded, setExpanded] = useLocalStorage(
    ACTIVE_SECTION_EXPANDED_KEY,
    true,
    Schema.Boolean,
  );
  return { expanded, toggle: () => setExpanded((value) => !value) };
}

interface FoldableSection {
  readonly name: string;
  /** Whether the sidebar shows a header for it now. */
  readonly listed: boolean;
  readonly expanded: boolean;
  readonly toggle: () => void;
}

/** Folds every section on one shortcut, and reopens the ones that were open on the next press. */
export function useFoldSectionsShortcut(sections: readonly FoldableSection[]) {
  const [reopenNames, setReopenNames] = useLocalStorage(
    REOPEN_SECTIONS_KEY,
    NO_SECTION_NAMES,
    SectionNames,
  );
  const foldOrReopen = useStableCallback(() => {
    const open = sections.filter((section) => section.expanded);
    if (open.some((section) => section.listed)) {
      setReopenNames(open.map((section) => section.name));
      for (const section of open) section.toggle();
      return;
    }
    const closed = sections.filter((section) => !section.expanded);
    const reopened = closed.filter((section) => reopenNames.includes(section.name));
    const target = reopened.some((section) => section.listed) ? reopened : closed;
    for (const section of target) section.toggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener for the fold shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("[data-keybinding-capture]")
      ) {
        return;
      }
      if (!matchesKeybindingShortcut(event, FOLD_SECTIONS_SHORTCUT, navigator.platform)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) foldOrReopen();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [foldOrReopen]);
}
