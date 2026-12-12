import React, { type ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning';

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
