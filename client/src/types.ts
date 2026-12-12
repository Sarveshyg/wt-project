export type UserRole = 'student' | 'instructor' | 'admin';

export type AppView = 'overview' | 'planner' | 'subjects' | 'history' | 'insights' | 'settings';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  daily_goal_minutes?: number;
  created_at?: string;
}

export interface DashboardSummary {
  totalMinutes?: number;
  sessions?: number;
  avgSession?: number;
  todayMinutes?: number;
  dailyGoalMinutes?: number;
}

export interface Topic {
  id: number;
  subjectId: number;
  name: string;
  mastery: number;
}

export interface SubjectWithTopics {
  id: number;
  name: string;
  color: string;
  targetHours: number;
  loggedMinutes: number;
  mastery: number;
  topics: Topic[];
}

export interface DashboardSubject {
  id: number;
  name: string;
  color: string;
  target_hours: number;
  minutes: number;
  mastery: number;
}

export type SessionCategory = 'Lecture' | 'Practice' | 'Revision' | 'Project' | 'Reading';

export interface StudySession {
  id: number;
  user_id: number;
  subject_id: number;
  topic_id: number | null;
  minutes: number;
  category?: SessionCategory;
  focus_rating?: number | null;
  notes: string | null;
  studied_on: string;
  created_at?: string;
  subject: string;
  subjectColor?: string;
  topic: string | null;
}

export interface PaginatedSessions {
  items: StudySession[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DashboardData {
  summary: DashboardSummary;
  subjects: DashboardSubject[];
  recent: StudySession[];
}

export type AnalyticsRange = '7d' | '30d' | 'all';

export interface SubjectBreakdownItem {
  subjectId: number;
  subject: string;
  color?: string;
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

export interface AnalyticsReport {
  range: AnalyticsRange;
  totalHours: number;
  activeStreakDays: number;
  longestStreakDays?: number;
  dailySeries?: DailySeriesPoint[];
  heatmap?: DailySeriesPoint[];
  categoryBreakdown?: CategoryBreakdownItem[];
  recommendations?: SubjectRecommendation[];
  subjectBreakdown: SubjectBreakdownItem[];
}

export type PlanStatus = 'planned' | 'completed' | 'skipped';

export interface StudyPlan {
  id: number;
  user_id: number;
  subject_id: number;
  topic_id: number | null;
  planned_date: string;
  planned_minutes: number;
  status: PlanStatus;
  notes: string | null;
  subject: string;
  subjectColor?: string;
  topic: string | null;
}

export interface WeeklyPlannerData {
  weekStart: string;
  weekEnd: string;
  items: StudyPlan[];
  actualByDate: Record<string, number>;
}

export interface Flashcard {
  id: number;
  topicId: number;
  question: string;
  answer: string;
  confidence: number;
  lastReviewedAt: string | null;
}

export interface TopicReviewSummary {
  mastery: number;
  reviewedCount: number;
  knownCount: number;
}

export type ResourceKind = 'video' | 'article' | 'docs' | 'book' | 'other';

export interface SubjectMilestone {
  id: number;
  subjectId: number;
  title: string;
  dueDate: string | null;
  completed: boolean | number;
}

export interface SubjectResource {
  id: number;
  subjectId: number;
  title: string;
  url: string;
  kind: ResourceKind;
}

export interface SubjectDetails {
  milestones: SubjectMilestone[];
  resources: SubjectResource[];
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: string;
}

export interface AchievementsReport {
  xp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  badges: AchievementBadge[];
}
