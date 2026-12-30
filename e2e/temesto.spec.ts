import { expect, test } from "@playwright/test";

test("core Temesጦ user journey: auth -> calendar (GC & EC) -> timer -> thoughts -> planner -> analytics -> settings", async ({
  page,
}) => {
  const uniqueEmail = `e2e-${Date.now()}@example.com`;

  // 1. Register new account
  await page.goto("/auth");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByPlaceholder("Your name").fill("E2E Tester");
  await page.getByPlaceholder("you@example.com").fill(uniqueEmail);
  await page.getByPlaceholder("Create a password").fill("strongpassword123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("On your schedule")).toBeVisible();

  // 2. Add a task via the day cell '+' button and verify Task Detail Modal opens in GC and EC modes
  await page.getByRole("button", { name: /^Add task on / }).first().click();
  await page.getByPlaceholder("e.g. Review the component library").fill("Design review");
  await page.getByRole("dialog", { name: "Add a task" }).getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Design review").first()).toBeVisible();

  // Toggle to Amharic Ethiopian Calendar (EC) and open task detail modal (guards against RangeError regression)
  await page.getByRole("button", { name: "EC" }).click();
  await page.getByText("Design review").first().click();
  await expect(page.getByRole("dialog", { name: "Task details" })).toBeVisible();
  await page.getByRole("button", { name: "Start Focus" }).click();

  // 3. Timer running, survives reload, and finishes cleanly
  await expect(page.getByRole("tablist", { name: "Timer mode" })).toBeVisible();
  await expect(page.getByText("Design review").first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Finish" })).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText(/Focus session saved/)).toBeVisible();

  // 4. Thoughts brain dump capture & resolve
  await page.getByRole("link", { name: "Thoughts" }).click();
  await page.getByPlaceholder("What's on your mind?").fill("Check typography scale");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Check typography scale")).toBeVisible();
  await page.getByRole("button", { name: "Mark thought resolved" }).first().click();
  await page.getByRole("tab", { name: /Resolved/ }).click();
  await expect(page.getByText("Check typography scale")).toBeVisible();

  // 5. Planner loads infinite whiteboard
  await page.getByRole("link", { name: "Planner" }).click();
  await expect(page.getByRole("heading", { name: "Planner" })).toBeVisible();
  await expect(page.getByText("Drawings saved")).toBeVisible();

  // 6. Analytics renders all 3 KPIs and 4 charts (no excluded cards) + EC toggle
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByText("Total deep work")).toBeVisible();
  await expect(page.getByText("Focus streak")).toBeVisible();
  await expect(page.getByText("Completion rate")).toBeVisible();
  await expect(page.getByText("Planned vs. actual")).toBeVisible();
  await expect(page.getByText("Category breakdown")).toBeVisible();
  await expect(page.getByText("Peak focus")).toBeVisible();
  await expect(page.getByText("Consistency grid")).toBeVisible();
  await expect(page.getByRole("group", { name: "Analytics calendar system" })).toBeVisible();

  // 7. Settings & Account pages load cleanly
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("Appearance")).toBeVisible();
  await expect(page.getByRole("button", { name: "White" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Export JSON backup" })).toBeVisible();

  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByText("Signed in as E2E Tester")).toBeVisible();
});
