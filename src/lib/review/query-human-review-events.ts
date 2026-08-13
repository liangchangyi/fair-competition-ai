import "server-only";

import type { createClient } from "@/lib/supabase/server";
import {
  mapHumanReviewEventRow,
  type HumanReviewEventRecord,
  type HumanReviewEventRow,
} from "@/lib/review/human-review-events";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function listHumanReviewEventsForTask(input: {
  supabase: SupabaseServerClient;
  taskId: string;
}): Promise<HumanReviewEventRecord[]> {
  const { data, error } = await input.supabase
    .from("human_review_events")
    .select("id, review_task_id, previous_status, new_status, comment, created_at")
    .eq("review_task_id", input.taskId)
    .order("created_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  const events: HumanReviewEventRecord[] = [];
  for (const row of data as HumanReviewEventRow[]) {
    const mapped = mapHumanReviewEventRow(row);
    if (mapped) {
      events.push(mapped);
    }
  }
  return events;
}
