import React, { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { request } from '../api/client.ts';
import type { DueFlashcard, RecallRating } from '../types.ts';
import { Badge } from './ui/Badge.tsx';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

interface DueReviewModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted: () => void;
}

export function DueReviewModal({ open, onClose, onCompleted }: DueReviewModalProps) {
  const { showToast } = useToast();
  const [cards, setCards] = useState<DueFlashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  async function loadDue() {
    setLoading(true);
    try {
      const data = await request<DueFlashcard[]>('/flashcards/due');
      setCards(data);
      setIndex(0);
      setFlipped(false);
      setReviewedCount(0);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load due flashcards', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) loadDue();
  }, [open]);

  async function rateCard(rating: RecallRating) {
    const current = cards[index];
    if (!current) return;
    try {
      await request(`/flashcards/${current.id}/rate`, {
        method: 'POST',
        body: JSON.stringify({ rating }),
      });
      setReviewedCount((c) => c + 1);
      if (index + 1 < cards.length) {
        setIndex((i) => i + 1);
        setFlipped(false);
      } else {
        setCards([]);
        showToast('All due flashcards reviewed!', 'success');
        onCompleted();
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to rate card', 'error');
    }
  }

  const current = cards[index];

  return (
    <Modal open={open} title="Daily Spaced-Repetition Queue" onClose={onClose}>
      {loading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>Loading due cards...</p>
      ) : !current ? (
        <div style={{ textAlign: 'center', padding: '18px 8px', display: 'grid', gap: 10 }}>
          <div style={{ margin: '0 auto', color: 'var(--success)' }}>
            <CheckCircle2 size={32} />
          </div>
          <h3 style={{ fontSize: 18 }}>You&apos;re all caught up!</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
            {reviewedCount > 0
              ? `Reviewed ${reviewedCount} cards. Next review intervals have been scheduled.`
              : 'No flashcards are due right now.'}
          </p>
          <div style={{ marginTop: 6 }}>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Badge tone="primary">
              <Sparkles size={12} />
              {current.subject} · {current.topic}
            </Badge>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {index + 1} / {cards.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            style={{
              width: '100%',
              minHeight: 150,
              padding: 20,
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-strong)',
              background: flipped ? 'var(--primary-soft)' : 'var(--bg-app)',
              color: 'var(--text-primary)',
              textAlign: 'center',
              display: 'grid',
              placeItems: 'center',
              gap: 8,
            }}
          >
            <span className="eyebrow">{flipped ? 'Answer' : 'Question'}</span>
            <strong style={{ fontSize: 15.5 }}>{flipped ? current.answer : current.question}</strong>
          </button>

          {flipped ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              <Button variant="secondary" size="sm" onClick={() => rateCard('again')}>
                Again
              </Button>
              <Button variant="secondary" size="sm" onClick={() => rateCard('hard')}>
                Hard
              </Button>
              <Button size="sm" onClick={() => rateCard('good')}>
                Good
              </Button>
              <Button size="sm" style={{ background: '#059669' }} onClick={() => rateCard('easy')}>
                Easy
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setFlipped(true)}>
              Show Answer
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
