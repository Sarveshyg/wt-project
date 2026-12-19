export interface WeeklyQuestStats {
  weekSessions: number;
  weekMinutes: number;
  distinctSubjects: number;
  reviewedCards: number;
}

export interface WeeklyQuest {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  current: number;
  target: number;
  completed: boolean;
}

export interface WeeklyQuestsReport {
  bonusXp: number;
  quests: WeeklyQuest[];
}

export function computeWeeklyQuests(stats: WeeklyQuestStats): WeeklyQuestsReport {
  const quests: WeeklyQuest[] = [
    {
      id: 'five-sessions',
      title: 'Consistent Learner',
      description: 'Log at least 5 study sessions this week.',
      xpReward: 75,
      current: Math.min(5, stats.weekSessions),
      target: 5,
      completed: stats.weekSessions >= 5,
    },
    {
      id: 'five-hours',
      title: '5-Hour Sprint',
      description: 'Accumulate 300 minutes (5h) of study this week.',
      xpReward: 100,
      current: Math.min(300, stats.weekMinutes),
      target: 300,
      completed: stats.weekMinutes >= 300,
    },
    {
      id: 'multi-subject',
      title: 'Balanced Curriculum',
      description: 'Study at least 3 different subjects this week.',
      xpReward: 60,
      current: Math.min(3, stats.distinctSubjects),
      target: 3,
      completed: stats.distinctSubjects >= 3,
    },
    {
      id: 'flashcard-sprint',
      title: 'Active Recall',
      description: 'Review at least 10 flashcards this week.',
      xpReward: 65,
      current: Math.min(10, stats.reviewedCards),
      target: 10,
      completed: stats.reviewedCards >= 10,
    },
  ];

  const bonusXp = quests.filter((q) => q.completed).reduce((sum, q) => sum + q.xpReward, 0);
  return { bonusXp, quests };
}
