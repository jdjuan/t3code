import { createMemoryHistory } from "@tanstack/react-router";
import {
  ORCHESTRATION_V2_WS_METHODS,
  type OrchestrationV2ShellStreamItem,
  type OrchestrationV2ThreadShell,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  answerRpc,
  ENVIRONMENT_ID,
  fakeDriver,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- the socket is the only fake layer, as in Sidebar.shortcuts.browser.test.tsx
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const SHELL = ORCHESTRATION_V2_WS_METHODS.subscribeShell;

/** Serves `working` as a running thread and `snoozed` as one that sleeps for years. */
async function serveWorkingAndSnoozed(working: string, snoozed: string) {
  // oxlint-disable-next-line t3code/no-manual-effect-runtime-in-tests -- only reads the fake's own handler to wrap it, in a test that renders the app
  const { session } = await Effect.runPromise(
    Effect.scoped(fakeDriver.connect({} as Parameters<FakeDriver["connect"]>[0])),
  );
  const subscribeShell = session.client[SHELL] as unknown as (
    input: object,
  ) => Stream.Stream<OrchestrationV2ShellStreamItem>;
  const place = (thread: OrchestrationV2ThreadShell): OrchestrationV2ThreadShell =>
    thread.id === working
      ? { ...thread, status: "running", activeRunId: thread.latestRunId }
      : thread.id === snoozed
        ? {
            ...thread,
            snoozedAt: thread.createdAt,
            snoozedUntil: DateTime.makeUnsafe("2999-01-01T00:00:00.000Z"),
          }
        : thread;
  return answerRpc(SHELL, (input: object) =>
    subscribeShell(input).pipe(
      Stream.map((item) =>
        item.kind === "snapshot"
          ? {
              ...item,
              snapshot: { ...item.snapshot, threads: item.snapshot.threads.map(place) },
            }
          : item,
      ),
    ),
  );
}

it("folds Working, Snoozed and Settled on one shortcut and never Active", async () => {
  localStorage.clear();
  const threads = ["active-a", "active-b", "working", "snoozed"].map((id) =>
    threadWithHistory(id, 1),
  );
  using _environment = installFakeEnvironment(threads);
  using _shell = await serveWorkingAndSnoozed("working", "snoozed");
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1400, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${threads[0]!.id}`] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, { router: false });

  const toggle = (name: string) => page.getByTestId(`sidebar-${name}-shelf-toggle`);
  const expectOpen = async (open: { working: boolean; snoozed: boolean; settled: boolean }) => {
    for (const [name, expanded] of Object.entries(open)) {
      await expect.element(toggle(name)).toHaveAttribute("aria-expanded", String(expanded));
    }
    // Both Active threads are always listed, plus the one in each open section.
    const rows = 2 + Number(open.working) + Number(open.snoozed);
    await vi.waitFor(() =>
      expect(document.querySelectorAll("[data-thread-item]").length).toBe(rows),
    );
  };
  const press = () => userEvent.keyboard("{Meta>}{Alt>}s{/Alt}{/Meta}");

  await expectOpen({ working: false, snoozed: false, settled: false });
  await userEvent.click(toggle("working"));
  await expectOpen({ working: true, snoozed: false, settled: false });

  // The composer has focus while the user types, and the shortcut must still work there.
  await userEvent.click(page.getByTestId("composer-editor"));
  await press();
  await expectOpen({ working: false, snoozed: false, settled: false });
  expect(page.getByTestId("composer-editor").element().textContent).toBe("");

  await press();
  await expectOpen({ working: true, snoozed: false, settled: false });

  await userEvent.click(toggle("snoozed"));
  await userEvent.click(toggle("settled"));
  await expectOpen({ working: true, snoozed: true, settled: true });
  await press();
  await expectOpen({ working: false, snoozed: false, settled: false });
  await press();
  await expectOpen({ working: true, snoozed: true, settled: true });
});
