export const TASK_GROUP_DAY_COUNT = 5;

export type TaskGroupBucket = {
  a: unknown[];
  b: unknown[];
};

export type TaskWarehouseDays = Record<number, TaskGroupBucket>;

export const VALID_TASK_GROUPS = Array.from({ length: TASK_GROUP_DAY_COUNT * 2 }, (_, index) => (
  `Day ${Math.floor(index / 2) + 1} ${index % 2 === 0 ? 'A' : 'B'}`
));

export function parseTaskGroup(group: string) {
  const match = group.trim().match(/^Day\s+(\d+)\s+([AB])$/i);
  if (!match) return null;

  const day = Number(match[1]);
  const key = match[2].toLowerCase() as 'a' | 'b';

  if (!Number.isInteger(day) || day < 1 || day > TASK_GROUP_DAY_COUNT) return null;

  return {
    day,
    key,
    normalized: `Day ${day} ${match[2].toUpperCase()}`,
  };
}

export function getTaskGroupProducts(warehouseDays: TaskWarehouseDays | null | undefined, group: string) {
  const parsed = parseTaskGroup(group);
  if (!parsed) return [];
  return warehouseDays?.[parsed.day]?.[parsed.key] ?? [];
}

export function getAvailableTaskGroups(warehouseDays: TaskWarehouseDays | null | undefined) {
  if (!warehouseDays) return [...VALID_TASK_GROUPS];
  return VALID_TASK_GROUPS.filter((group) => getTaskGroupProducts(warehouseDays, group).length > 0);
}

export function pickRandomTaskGroup(groups: string[], excludeGroup?: string) {
  if (groups.length === 0) return null;

  const filteredGroups = excludeGroup ? groups.filter((group) => group !== excludeGroup) : groups;
  const source = filteredGroups.length > 0 ? filteredGroups : groups;

  return source[Math.floor(Math.random() * source.length)] ?? null;
}