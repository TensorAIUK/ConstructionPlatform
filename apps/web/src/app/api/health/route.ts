import { NextResponse } from "next/server";
import { scheduleActivities } from "@cp/domain";

export async function GET() {
  const sample = scheduleActivities(
    [
      { activityId: "A1", name: "Excavation", durationDays: 5 },
      { activityId: "A2", name: "Foundations", durationDays: 5 },
    ],
    [{ predecessorId: "A1", successorId: "A2", type: "FS" }]
  );

  return NextResponse.json({
    status: "ok",
    service: "construction-platform-web",
    sampleScheduleDays: sample[1]?.finishDay ?? 0,
  });
}
