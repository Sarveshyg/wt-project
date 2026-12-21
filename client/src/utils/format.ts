export function formatTimerDisplay(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (safeSeconds % 60).toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

export function formatMinutesAsHours(minutes: number): string {
  return `${(Math.max(0, minutes) / 60).toFixed(1)}h`;
}

export function calculateCompletionPct(loggedHours: number, targetHours: number): number {
  if (targetHours <= 0) return 0;
  return Math.min(100, Math.round((loggedHours / targetHours) * 100));
}
