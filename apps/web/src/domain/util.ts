export function alive<T extends { deletedAt?: number }>(records: readonly T[]): T[] {
  return records.filter((r) => r.deletedAt === undefined || r.deletedAt === null);
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(Number.parseFloat((value * factor).toPrecision(12))) / factor;
}
