export const SORT_KEY_PREFIX = {
  todo: "TODO#",
  habit: "HABIT#",
  log: "LOG#",
  note: "NOTE#",
  goal: "GOAL#",
  event: "EVENT#",
  workout: "WORKOUT#",
} as const;

export function partitionKey(userId: string): string {
  return `U#${userId}`;
}

export function todoKey(id: string): string {
  return `${SORT_KEY_PREFIX.todo}${id}`;
}

export function habitKey(id: string): string {
  return `${SORT_KEY_PREFIX.habit}${id}`;
}

export function logKey(date: string): string {
  return `${SORT_KEY_PREFIX.log}${date}`;
}

export function noteKey(createdAt: string, id: string): string {
  return `${SORT_KEY_PREFIX.note}${createdAt}#${id}`;
}

export function goalKey(week: string, id: string): string {
  return `${SORT_KEY_PREFIX.goal}${week}#${id}`;
}

export function eventKey(id: string): string {
  return `${SORT_KEY_PREFIX.event}${id}`;
}

export function workoutKey(date: string): string {
  return `${SORT_KEY_PREFIX.workout}${date}`;
}
