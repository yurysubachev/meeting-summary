import { describe, expect, it } from "vitest";
import { groupTasksByAssignee } from "@/lib/tasks";
import type { SummaryTask } from "@/lib/validate";

function task(title: string, assignee: string | null = null, due: string | null = null): SummaryTask {
  return { title, assignee, due };
}

describe("groupTasksByAssignee", () => {
  it("собирает задачи одного человека в одну группу в порядке первого упоминания", () => {
    const groups = groupTasksByAssignee([
      task("Подготовить макет", "Аня"),
      task("Проверить форму", "Борис"),
      task("Подготовить текст", "Аня"),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0].assignee).toBe("Аня");
    expect(groups[0].tasks.map((item) => item.title)).toEqual(["Подготовить макет", "Подготовить текст"]);
    expect(groups[1].assignee).toBe("Борис");
    expect(groups[1].tasks).toHaveLength(1);
  });

  it("задачи без ответственного – отдельная группа в конце", () => {
    const groups = groupTasksByAssignee([
      task("Написать письмо"),
      task("Проверить форму", "Борис"),
      task("Позвонить клиенту"),
    ]);

    expect(groups.map((group) => group.assignee)).toEqual(["Борис", null]);
    expect(groups[1].tasks.map((item) => item.title)).toEqual(["Написать письмо", "Позвонить клиенту"]);
  });

  it("пустой список – пустые группы", () => {
    expect(groupTasksByAssignee([])).toEqual([]);
  });

  it("один человек с одной задачей", () => {
    const groups = groupTasksByAssignee([task("Сделать отчет", "Мария", "к среде")]);

    expect(groups).toEqual([
      { assignee: "Мария", tasks: [task("Сделать отчет", "Мария", "к среде")] },
    ]);
  });

  it("пробелы в имени не создают отдельную группу", () => {
    const groups = groupTasksByAssignee([task("Раз", "Аня"), task("Два", " Аня ")]);

    expect(groups).toHaveLength(1);
    expect(groups[0].tasks).toHaveLength(2);
  });
});
