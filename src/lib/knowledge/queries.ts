import "server-only";

import {
  KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_MANAGEMENT_QUERY_NAMES,
} from "@/lib/knowledge/knowledge-management-query-names";
import { logKnowledgeManagementData } from "@/lib/knowledge/knowledge-management-log";
import {
  mapCaseRowToKnowledgeCase,
  mapDocumentRowToRegulation,
  mapReviewRuleRowToRule,
  validitySortRank,
} from "@/lib/knowledge/mappers";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import { createClient } from "@/lib/supabase/server";
import type { CaseRow, DocumentRow, ReviewRuleRow } from "@/types/database";
import type { CaseItem, RegulationItem, RuleItem } from "@/types/knowledge";

export type KnowledgeQueryErrors = {
  documents?: string;
  cases?: string;
  rules?: string;
};

export type KnowledgeDataResult = {
  documents: RegulationItem[];
  cases: CaseItem[];
  rules: RuleItem[];
  errors: KnowledgeQueryErrors;
};

function sortDocuments(rows: DocumentRow[]): DocumentRow[] {
  return [...rows].sort((a, b) => {
    const byValidity =
      validitySortRank(a.validity_status) - validitySortRank(b.validity_status);
    if (byValidity !== 0) {
      return byValidity;
    }

    const byCreated = b.created_at.localeCompare(a.created_at);
    if (byCreated !== 0) {
      return byCreated;
    }

    return a.title.localeCompare(b.title, "zh-CN");
  });
}

function sortCases(rows: CaseRow[]): CaseRow[] {
  return [...rows].sort((a, b) => {
    if (a.publish_date && b.publish_date) {
      return b.publish_date.localeCompare(a.publish_date);
    }
    if (a.publish_date && !b.publish_date) {
      return -1;
    }
    if (!a.publish_date && b.publish_date) {
      return 1;
    }
    return b.created_at.localeCompare(a.created_at);
  });
}

function sortRules(rows: ReviewRuleRow[]): ReviewRuleRow[] {
  return [...rows].sort((a, b) => a.rule_code.localeCompare(b.rule_code));
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

export async function getKnowledgeData(): Promise<KnowledgeDataResult> {
  const startedAt = performance.now();
  const errors: KnowledgeQueryErrors = {};
  let documents: RegulationItem[] = [];
  let cases: CaseItem[] = [];
  let rules: RuleItem[] = [];

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    logKnowledgeManagementData({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      failedSectionCount: 3,
      errorCode: "KNOWLEDGE_DATA_UNAVAILABLE",
    });
    return {
      documents: [],
      cases: [],
      rules: [],
      errors: {
        documents: KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE,
        cases: KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE,
        rules: KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE,
      },
    };
  }

  const [documentsOutcome, casesOutcome, rulesOutcome] = await Promise.all([
    (async () => {
      try {
        return await executeReadOnlySupabaseQuery({
          queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.DOCUMENTS,
          query: (signal) =>
            supabase
              .from("documents")
              .select("*")
              .retry(false)
              .abortSignal(signal),
        });
      } catch (error: unknown) {
        if (error instanceof ReadOnlyQueryUnavailableError) {
          return { data: null, error: { code: "TRANSPORT" } };
        }
        throw error;
      }
    })(),
    (async () => {
      try {
        return await executeReadOnlySupabaseQuery({
          queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.CASES,
          query: (signal) =>
            supabase.from("cases").select("*").retry(false).abortSignal(signal),
        });
      } catch (error: unknown) {
        if (error instanceof ReadOnlyQueryUnavailableError) {
          return { data: null, error: { code: "TRANSPORT" } };
        }
        throw error;
      }
    })(),
    (async () => {
      try {
        return await executeReadOnlySupabaseQuery({
          queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.REVIEW_RULES,
          query: (signal) =>
            supabase
              .from("review_rules")
              .select("*")
              .retry(false)
              .abortSignal(signal),
        });
      } catch (error: unknown) {
        if (error instanceof ReadOnlyQueryUnavailableError) {
          return { data: null, error: { code: "TRANSPORT" } };
        }
        throw error;
      }
    })(),
  ]);

  if (documentsOutcome.error) {
    errors.documents = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE;
  } else {
    documents = sortDocuments(
      (documentsOutcome.data ?? []) as DocumentRow[],
    ).map(mapDocumentRowToRegulation);
  }

  if (casesOutcome.error) {
    errors.cases = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE;
  } else {
    cases = sortCases((casesOutcome.data ?? []) as CaseRow[]).map(
      mapCaseRowToKnowledgeCase,
    );
  }

  if (rulesOutcome.error) {
    errors.rules = KNOWLEDGE_DATA_UNAVAILABLE_MESSAGE;
  } else {
    rules = sortRules((rulesOutcome.data ?? []) as ReviewRuleRow[]).map(
      mapReviewRuleRowToRule,
    );
  }

  const failedSectionCount = [
    errors.documents,
    errors.cases,
    errors.rules,
  ].filter(Boolean).length;

  if (failedSectionCount === 3) {
    logKnowledgeManagementData({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      failedSectionCount,
      errorCode: "KNOWLEDGE_DATA_UNAVAILABLE",
    });
  } else if (failedSectionCount > 0) {
    logKnowledgeManagementData({
      status: "partial-failure",
      durationMs: elapsedMs(startedAt),
      failedSectionCount,
      errorCode: "KNOWLEDGE_DATA_UNAVAILABLE",
    });
  } else {
    logKnowledgeManagementData({
      status: "success",
      durationMs: elapsedMs(startedAt),
      failedSectionCount: 0,
    });
  }

  return { documents, cases, rules, errors };
}
