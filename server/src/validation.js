export function validateSession(input) {
  const minutes = Number(input?.minutes);
  if (!input?.subjectId || !Number.isInteger(minutes) || minutes < 1 || !input?.studiedOn) {
    return { valid: false, message: 'subjectId, positive integer minutes, and studiedOn are required' };
  }
  return { valid: true };
}
