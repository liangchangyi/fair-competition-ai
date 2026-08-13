import type { ChunkingError, ChunkingWarning } from "@/types/document-chunk";

type ParsingAlertsProps = {
  errors: readonly ChunkingError[];
  warnings: readonly ChunkingWarning[];
};

export function ParsingAlerts({ errors, warnings }: ParsingAlertsProps) {
  if (errors.length === 0 && warnings.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {errors.length > 0 ? (
        <div className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-3">
          <p className="text-sm font-medium text-[#7a3030]">错误</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#7a3030]">
            {errors.map((error) => (
              <li key={`${error.code}-${error.message}`}>{error.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="rounded-sm border border-[#d6c7a1] bg-[#f7f1e4] px-3 py-3">
          <p className="text-sm font-medium text-[#7a5b20]">警告</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#7a5b20]">
            {warnings.map((warning) => (
              <li key={`${warning.code}-${warning.message}-${warning.chunkIndex ?? ""}`}>
                {warning.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
