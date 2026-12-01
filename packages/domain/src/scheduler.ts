export interface ProgrammeActivityInput {
  activityId: string;
  name: string;
  durationDays: number;
}

export interface ActivityDependencyInput {
  predecessorId: string;
  successorId: string;
  type: "FS" | "SS";
  lagDays?: number;
}

export interface ScheduledActivity {
  activityId: string;
  name: string;
  startDay: number;
  finishDay: number;
  durationDays: number;
}

export class CircularDependencyError extends Error {
  constructor(cycleInfo: string) {
    super(`Circular dependency detected: ${cycleInfo}`);
    this.name = "CircularDependencyError";
  }
}

export function scheduleActivities(
  activities: ProgrammeActivityInput[],
  dependencies: ActivityDependencyInput[]
): ScheduledActivity[] {
  const actMap = new Map(activities.map((a) => [a.activityId, a]));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, ActivityDependencyInput[]>();

  for (const a of activities) {
    inDegree.set(a.activityId, 0);
    adj.set(a.activityId, []);
  }

  for (const d of dependencies) {
    if (!actMap.has(d.predecessorId) || !actMap.has(d.successorId)) {
      throw new Error(`Invalid dependency reference: ${d.predecessorId} -> ${d.successorId}`);
    }
    if (d.predecessorId === d.successorId) {
      throw new CircularDependencyError(`${d.predecessorId} -> ${d.successorId}`);
    }
    adj.get(d.predecessorId)!.push(d);
    inDegree.set(d.successorId, (inDegree.get(d.successorId) ?? 0) + 1);
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const startDay = new Map<string, number>();
  const finishDay = new Map<string, number>();
  for (const a of activities) {
    startDay.set(a.activityId, 0);
  }

  let visited = 0;
  while (queue.length > 0) {
    const currId = queue.shift()!;
    visited++;
    const curr = actMap.get(currId)!;
    const currStart = startDay.get(currId) ?? 0;
    const currFinish = currStart + curr.durationDays;
    finishDay.set(currId, currFinish);

    for (const dep of adj.get(currId) ?? []) {
      const lag = dep.lagDays ?? 0;
      const candidateStart = dep.type === "FS" ? currFinish + lag : currStart + lag;
      const existingStart = startDay.get(dep.successorId) ?? 0;
      if (candidateStart > existingStart) {
        startDay.set(dep.successorId, candidateStart);
      }
      const nextDeg = (inDegree.get(dep.successorId) ?? 0) - 1;
      inDegree.set(dep.successorId, nextDeg);
      if (nextDeg === 0) {
        queue.push(dep.successorId);
      }
    }
  }

  if (visited !== activities.length) {
    throw new CircularDependencyError("Cycle exists in activity dependency graph");
  }

  return activities.map((a) => ({
    activityId: a.activityId,
    name: a.name,
    startDay: startDay.get(a.activityId) ?? 0,
    finishDay: finishDay.get(a.activityId) ?? a.durationDays,
    durationDays: a.durationDays,
  }));
}

export function calculateDelayImpact(
  activities: ProgrammeActivityInput[],
  dependencies: ActivityDependencyInput[],
  delayedActivityId: string,
  delayDays: number
): { activityId: string; previousFinishDay: number; newFinishDay: number; slipDays: number }[] {
  const baseline = scheduleActivities(activities, dependencies);
  const baseMap = new Map(baseline.map((b) => [b.activityId, b]));

  const updatedActivities = activities.map((a) =>
    a.activityId === delayedActivityId
      ? { ...a, durationDays: a.durationDays + delayDays }
      : a
  );

  const revised = scheduleActivities(updatedActivities, dependencies);
  return revised
    .map((r) => {
      const prev = baseMap.get(r.activityId)!;
      return {
        activityId: r.activityId,
        previousFinishDay: prev.finishDay,
        newFinishDay: r.finishDay,
        slipDays: r.finishDay - prev.finishDay,
      };
    })
    .filter((item) => item.slipDays > 0);
}
