import { describe, expect, it } from 'vitest';
import { isValidISODate } from './formKit';

describe('isValidISODate', () => {
  it('accepts real calendar dates', () => {
    expect(isValidISODate('2026-12-22')).toBe(true);
    expect(isValidISODate('2026-01-31')).toBe(true);
    expect(isValidISODate('2026-12-31')).toBe(true);
  });

  it('handles leap years, including the century rules', () => {
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2000-02-29')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('1900-02-29')).toBe(false);
    expect(isValidISODate('1900-02-28')).toBe(true);
  });

  it('rejects days that do not exist in the month', () => {
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-04-31')).toBe(false);
    expect(isValidISODate('2026-05-32')).toBe(false);
  });

  it('rejects out-of-range months, days and malformed formats', () => {
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('2026-00-15')).toBe(false);
    expect(isValidISODate('2026-01-00')).toBe(false);
    expect(isValidISODate('2026-1-1')).toBe(false);
    expect(isValidISODate('20260222')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  it('rejects years below 100 that Date.UTC would silently shift to 1900+y', () => {
    expect(isValidISODate('0026-01-01')).toBe(false);
    expect(isValidISODate('0099-12-31')).toBe(false);
    expect(isValidISODate('0100-01-01')).toBe(true);
  });
});