import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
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

it("folds every section on one shortcut and reopens the ones that were open", async () => {
  localStorage.clear();
  const threads = ["thread-a", "thread-b", "thread-c"].map((id) => threadWithHistory(id, 1));
  using _environment = installFakeEnvironment(threads);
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

  const active = page.getByTestId("sidebar-active-shelf-toggle");
  const settled = page.getByTestId("sidebar-settled-shelf-toggle");
  const rows = () => document.querySelectorAll("[data-thread-item]").length;
  const press = () => userEvent.keyboard("{Meta>}{Alt>}s{/Alt}{/Meta}");

  await expect.element(active).toHaveAttribute("aria-expanded", "true");
  await expect.element(settled).toHaveAttribute("aria-expanded", "false");
  await vi.waitFor(() => expect(rows()).toBe(3));

  // The composer has focus while the user types, and the shortcut must still work there.
  await userEvent.click(page.getByTestId("composer-editor"));
  await press();
  await expect.element(active).toHaveAttribute("aria-expanded", "false");
  // The open thread stays listed, as it does in the other sections.
  await vi.waitFor(() => expect(rows()).toBe(1));
  expect(page.getByTestId("composer-editor").element().textContent).toBe("");

  await press();
  await expect.element(active).toHaveAttribute("aria-expanded", "true");
  await expect.element(settled).toHaveAttribute("aria-expanded", "false");
  await vi.waitFor(() => expect(rows()).toBe(3));

  await userEvent.click(settled);
  await press();
  await expect.element(active).toHaveAttribute("aria-expanded", "false");
  await expect.element(settled).toHaveAttribute("aria-expanded", "false");
  await press();
  await expect.element(active).toHaveAttribute("aria-expanded", "true");
  await expect.element(settled).toHaveAttribute("aria-expanded", "true");

  await userEvent.click(active);
  await vi.waitFor(() => expect(rows()).toBe(1));
});
