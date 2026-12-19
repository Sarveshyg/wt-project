export type UserRole = 'student' | 'instructor' | 'admin';

export interface AuthUser {
  id: number;
  name?: string;
  email?: string;
  role: UserRole;
}

export interface TokenPayload {
  sub: number;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface DatabaseClient {
  query: (sql: string, values?: unknown[]) => Promise<[any, any?]>;
}

export type AnalyticsRange = '7d' | '30d' | 'all';

export interface SubjectBreakdownItem {
  subjectId: number;
  subject: string;
  color: string;
  loggedHours: number;
  targetHours: number;
  completionPercentage: number;
}

export interface DailySeriesPoint {
  date: string;
  minutes: number;
}

export interface CategoryBreakdownItem {
  category: string;
  minutes: number;
  avgFocus: number | null;
}

export interface SubjectRecommendation {
  subjectId: number;
  subject: string;
  color: string;
  reason: string;
  remainingHours: number;
  etaDays: number | null;
}

export interface WeekComparison {
  thisWeekMinutes: number;
  lastWeekMinutes: number;
  deltaMinutes: number;
}

export interface AnalyticsReport {
  range: AnalyticsRange;
  totalHours: number;
  activeStreakDays: number;
  longestStreakDays: number;
  dailySeries: DailySeriesPoint[];
  heatmap: DailySeriesPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  recommendations: SubjectRecommendation[];
  weekComparison: WeekComparison;
  subjectBreakdown: SubjectBreakdownItem[];
}

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}
