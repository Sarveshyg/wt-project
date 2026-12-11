import type { ValidationResult } from './types.js';

export interface SessionInput {
  subjectId?: unknown;
  minutes?: unknown;
  studiedOn?: unknown;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateSession(input: SessionInput): ValidationResult {
  const subjectId = Number(input?.subjectId);
  const minutes = Number(input?.minutes);
  const studiedOn = typeof input?.studiedOn === 'string' ? input.studiedOn.slice(0, 10) : '';

  if (!Number.isInteger(subjectId) || subjectId < 1) {
    return { valid: false, message: 'A valid subjectId is required' };
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    return { valid: false, message: 'minutes must be an integer between 1 and 1440' };
  }
  if (!isValidIsoDate(studiedOn)) {
    return { valid: false, message: 'studiedOn must be a valid YYYY-MM-DD date' };
  }
  const maxAllowedDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (studiedOn > maxAllowedDate) {
    return { valid: false, message: 'studiedOn cannot be in the future' };
  }

  return { valid: true };
}
