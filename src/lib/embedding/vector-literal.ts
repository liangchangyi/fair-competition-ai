import "server-only";

const VECTOR_DIMENSIONS = 1024;

export class VectorLiteralError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VectorLiteralError";
  }
}

export function toPgVectorLiteral(values: readonly number[]): string {
  if (values.length !== VECTOR_DIMENSIONS) {
    throw new VectorLiteralError("向量长度必须为1024");
  }

  for (const value of values) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new VectorLiteralError("向量包含无效数值");
    }
  }

  return JSON.stringify(values);
}
