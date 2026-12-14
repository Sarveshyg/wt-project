export interface AchievementStats {
  totalMinutes: number;
  totalSessions: number;
  activeStreakDays: number;
  masteredTopicsCount: number;
  deepFocusSessionsCount: number;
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

export function computeAchievements(stats: AchievementStats): AchievementsReport {
  const xp = stats.totalMinutes * 2 + stats.totalSessions * 15 + stats.masteredTopicsCount * 50;
  const level = Math.floor(xp / 250) + 1;
  const currentLevelXp = (level - 1) * 250;
  const nextLevelXp = level * 250;

  const totalHours = stats.totalMinutes / 60;

  const badges: AchievementBadge[] = [
    {
      id: 'first-session',
      title: 'First Step',
      description: 'Log your very first study session.',
      unlocked: stats.totalSessions >= 1,
      progress: `${Math.min(1, stats.totalSessions)} / 1 session`,
    },
    {
      id: 'ten-hours',
      title: '10h Club',
      description: 'Accumulate 10 hours of focused study.',
      unlocked: totalHours >= 10,
      progress: `${Math.min(10, totalHours).toFixed(1)} / 10h`,
    },
    {
      id: 'fifty-hours',
      title: '50h Scholar',
      description: 'Reach 50 total study hours.',
      unlocked: totalHours >= 50,
      progress: `${Math.min(50, totalHours).toFixed(1)} / 50h`,
    },
    {
      id: 'week-streak',
      title: '7-Day Streak',
      description: 'Maintain an active study streak for 7 days.',
      unlocked: stats.activeStreakDays >= 7,
      progress: `${Math.min(7, stats.activeStreakDays)} / 7 days`,
    },
    {
      id: 'topic-master',
      title: 'Topic Master',
      description: 'Achieve 80%+ mastery on at least one topic.',
      unlocked: stats.masteredTopicsCount >= 1,
      progress: `${Math.min(1, stats.masteredTopicsCount)} / 1 topic`,
    },
    {
      id: 'deep-focus',
      title: 'Deep Focus',
      description: 'Complete 3 sessions of 45m+ with 4+ focus rating.',
      unlocked: stats.deepFocusSessionsCount >= 3,
      progress: `${Math.min(3, stats.deepFocusSessionsCount)} / 3 sessions`,
    },
  ];

  return { xp, level, currentLevelXp, nextLevelXp, badges };
}
