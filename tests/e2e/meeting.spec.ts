import { expect, test, type Page } from "@playwright/test";

const EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

/** Ждем, пока React смонтирует обработчики (в dev-режиме гидратация чуть позже загрузки). */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const textarea = document.querySelector("#transcript");
    return Boolean(textarea) && Object.keys(textarea as Element).some((key) => key.startsWith("__react"));
  });
}

async function openApp(page: Page) {
  await page.goto("/");
  await waitForHydration(page);
}

test("пустой ввод: показывает подсказку и не отправляет запрос", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/summarize")) apiRequests.push(request.url());
  });

  await openApp(page);
  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("Введите текст встречи – поле пустое.")).toBeVisible();
  await expect(page.locator("#transcript")).toBeFocused();
  expect(apiRequests).toHaveLength(0);
});

test("пробелы в поле: та же подсказка, запрос не уходит", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/summarize")) apiRequests.push(request.url());
  });

  await openApp(page);
  await page.locator("#transcript").fill("   \n\t  ");
  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("Введите текст встречи – поле пустое.")).toBeVisible();
  expect(apiRequests).toHaveLength(0);
});

test("успешный сценарий: резюме и задачи с ответственным, срок не выдуман", async ({ page }) => {
  let requestBody: unknown = null;

  await page.route("**/api/summarize", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        summary: "Команда договорилась выпустить первую версию в пятницу.",
        tasks: [
          { title: "Подготовить макет", assignee: "Аня", due: null },
          { title: "Проверить форму", assignee: "Борис", due: null },
        ],
      }),
    });
  });

  await openApp(page);
  await page.getByRole("button", { name: "Пример", exact: true }).click();
  await expect(page.locator("#transcript")).toHaveValue(EXAMPLE_TEXT);

  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("Готово")).toBeVisible();
  await expect(page.getByText("Команда договорилась выпустить первую версию в пятницу.")).toBeVisible();
  await expect(page.getByText("Подготовить макет")).toBeVisible();
  await expect(page.getByText("Проверить форму")).toBeVisible();

  // Исполнитель показан один раз – в заголовке своей группы; у каждого по одной задаче.
  await expect(page.getByText("Аня", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Борис", { exact: true })).toHaveCount(1);
  await expect(page.getByText("1 задача", { exact: true })).toHaveCount(2);

  // Пятница – дата релиза, а не срок задачи: бейджей срока быть не должно.
  await expect(page.getByText("пятница", { exact: true })).toHaveCount(0);

  // Введенный текст остался в поле.
  await expect(page.locator("#transcript")).toHaveValue(EXAMPLE_TEXT);

  // На сервер ушел именно введенный текст.
  expect(requestBody).toEqual({ text: EXAMPLE_TEXT });
});

test("встреча без задач: прямо об этом сообщает", async ({ page }) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        summary: "Обсудили итоги квартала и решили вернуться к теме через месяц.",
        tasks: [],
      }),
    }),
  );

  await openApp(page);
  await page.locator("#transcript").fill("Мы обсудили итоги квартала. Решили вернуться к теме через месяц.");
  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("На встрече задачи не обсуждались.")).toBeVisible();
});

test("ошибка сервера: понятное сообщение, текст сохранен, повтор работает", async ({ page }) => {
  let failNext = true;

  await page.route("**/api/summarize", async (route) => {
    if (failNext) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "LLM_ERROR",
            message: "Сервис обработки текста сейчас недоступен. Попробуйте еще раз.",
          },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        summary: "Команда договорилась выпустить первую версию в пятницу.",
        tasks: [{ title: "Подготовить макет", assignee: "Аня", due: null }],
      }),
    });
  });

  await openApp(page);
  await page.getByRole("button", { name: "Пример", exact: true }).click();
  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("Не получилось обработать текст")).toBeVisible();
  await expect(page.getByText("Сервис обработки текста сейчас недоступен. Попробуйте еще раз.")).toBeVisible();
  await expect(page.locator("#transcript")).toHaveValue(EXAMPLE_TEXT);

  failNext = false;
  await page.getByRole("button", { name: "Повторить" }).click();

  await expect(page.getByText("Готово")).toBeVisible();
  await expect(page.getByText("Подготовить макет")).toBeVisible();
});

test("слишком длинный текст: кнопка блокируется, запрос не уходит", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/summarize")) apiRequests.push(request.url());
  });

  await openApp(page);
  await page.locator("#transcript").fill("а".repeat(2_001));

  await expect(page.getByText("2 001 / 2 000 знаков")).toBeVisible();
  await expect(page.getByRole("button", { name: "Сделать резюме" })).toBeDisabled();
  expect(apiRequests).toHaveLength(0);
});

test("непонятный текст: «Мне непонятен ваш текст.» и кнопка «Повторить»", async ({ page }) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      status: 502,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "LLM_BAD_OUTPUT",
          message: "Пожалуйста, проверьте, что это действительно реальный текст и попробуйте еще раз.",
        },
      }),
    }),
  );

  await openApp(page);
  await page.locator("#transcript").fill("ааа аааа а");
  await page.getByRole("button", { name: "Сделать резюме" }).click();

  await expect(page.getByText("Мне непонятен ваш текст.")).toBeVisible();
  await expect(
    page.getByText("Пожалуйста, проверьте, что это действительно реальный текст и попробуйте еще раз."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Повторить" })).toBeVisible();
});

test("кнопки примеров подставляют свои тексты", async ({ page }) => {
  await openApp(page);

  await page.getByRole("button", { name: "Пример с группировкой задач" }).click();
  await expect(page.locator("#transcript")).toHaveValue(
    "Договорились выпустить первую версию сервиса в пятницу. Аня напишет текст и подготовит макет, Борис тоже допишет текст и проверит форму, чтобы все работало четко.",
  );

  await page.getByRole("button", { name: "Пример без задач" }).click();
  await expect(page.locator("#transcript")).toHaveValue(/кофе-брейка\.$/);
});

test("HTML из ответа модели показывается текстом и не выполняется", async ({ page }) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        summary: '<img src=x onerror="window.__xss=1"> и <b>жирный</b>',
        tasks: [
          {
            title: '<script>window.__xss=2</script>Сделать отчет',
            assignee: '<svg onload="window.__xss=3">Аня',
            due: '<img src=x onerror="window.__xss=4">к среде',
          },
        ],
      }),
    }),
  );

  await openApp(page);
  await page.locator("#transcript").fill("Аня сделает отчет к среде.");
  await page.getByRole("button", { name: "Сделать резюме" }).click();
  await expect(page.getByText("Готово")).toBeVisible();

  // Разметка из ответа видна как обычный текст.
  await expect(page.getByText("жирный", { exact: false })).toBeVisible();
  await expect(page.getByText("window.__xss=2", { exact: false })).toBeVisible();

  // И не превратилась в элементы DOM и не выполнилась.
  expect(await page.locator('img[src="x"], svg[onload], b').count()).toBe(0);
  expect(await page.evaluate(() => (globalThis as { __xss?: number }).__xss)).toBeUndefined();
});
