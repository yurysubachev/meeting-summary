import type { SummaryTask } from "./validate";

export type TaskGroup = {
  assignee: string | null;
  tasks: SummaryTask[];
};

/**
 * Группирует задачи по исполнителю: сначала группы с названными людьми
 * (в порядке первого упоминания), в конце – задачи без ответственного.
 */
export function groupTasksByAssignee(tasks: SummaryTask[]): TaskGroup[] {
  const groups: TaskGroup[] = [];
  const byAssignee = new Map<string, TaskGroup>();
  const unassigned: SummaryTask[] = [];

  for (const task of tasks) {
    const assignee = task.assignee?.trim() ?? "";

    if (assignee === "") {
      unassigned.push(task);
      continue;
    }

    let group = byAssignee.get(assignee);
    if (!group) {
      group = { assignee, tasks: [] };
      byAssignee.set(assignee, group);
      groups.push(group);
    }
    group.tasks.push(task);
  }

  if (unassigned.length > 0) {
    groups.push({ assignee: null, tasks: unassigned });
  }

  return groups;
}
