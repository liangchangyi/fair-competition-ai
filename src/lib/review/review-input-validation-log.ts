import type { PolicyInputValidationResult } from "./validate-policy-input";

export function logReviewInputValidation(
  result: PolicyInputValidationResult,
): void {
  if (result.valid) {
    if (process.env.NODE_ENV === "development") {
      console.debug(
        [
          "operation=review-input-validation",
          "status=passed",
          `characterCount=${result.characterCount}`,
        ].join(" "),
      );
    }
    return;
  }

  console.warn(
    [
      "operation=review-input-validation",
      "status=failed",
      `errorCode=${result.code}`,
    ].join(" "),
  );
}
