import React, { useEffect, useState, type FormEvent } from 'react';
import { Check, Layers, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { request } from '../api/client.ts';
import type { Flashcard, Topic, TopicReviewSummary } from '../types.ts';
import { Badge } from './ui/Badge.tsx';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

interface FlashcardsModalProps {
  open: boolean;
  topic: Topic | null;
  onClose: () => void;
  onMasteryUpdated: () => void;
}

export function FlashcardsModal({ open, topic, onClose, onMasteryUpdated }: FlashcardsModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'deck' | 'review'>('deck');
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(false);

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [adding, setAdding] = useState(false);

  const [reviewIndex, setReviewIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState<{ flashcardId: number; known: boolean }[]>([]);
  const [summary, setSummary] = useState<TopicReviewSummary | null>(null);

  async function loadCards(topicId: number) {
    setLoading(true);
    try {
      const data = await request<Flashcard[]>(`/topics/${topicId}/flashcards`);
      setCards(data);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load flashcards', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && topic) {
      setTab('deck');
      setQuestion('');
      setAnswer('');
      setReviewIndex(0);
      setFlipped(false);
      setResults([]);
      setSummary(null);
      loadCards(topic.id);
    }
  }, [open, topic]);

  async function addCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!topic || !question.trim() || !answer.trim()) return;
    setAdding(true);
    try {
      await request<Flashcard>(`/topics/${topic.id}/flashcards`, {
        method: 'POST',
        body: JSON.stringify({ question: question.trim(), answer: answer.trim() }),
      });
      setQuestion('');
      setAnswer('');
      showToast('Flashcard added', 'success');
      loadCards(topic.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to add flashcard', 'error');
    } finally {
      setAdding(false);
    }
  }

  async function deleteCard(cardId: number) {
    if (!topic) return;
    try {
      await request(`/flashcards/${cardId}`, { method: 'DELETE' });
      showToast('Flashcard removed', 'success');
      loadCards(topic.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete flashcard', 'error');
    }
  }

  function startReview() {
    setTab('review');
    setReviewIndex(0);
    setFlipped(false);
    setResults([]);
    setSummary(null);
  }

  async function recordAnswer(known: boolean) {
    if (!topic) return;
    const currentCard = cards[reviewIndex];
    const nextResults = [...results, { flashcardId: currentCard.id, known }];

    if (reviewIndex + 1 < cards.length) {
      setResults(nextResults);
      setReviewIndex((i) => i + 1);
      setFlipped(false);
      return;
    }

    try {
      const reviewSummary = await request<TopicReviewSummary>(`/topics/${topic.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ results: nextResults }),
      });
      setResults(nextResults);
      setSummary(reviewSummary);
      showToast(`Topic mastery updated to ${reviewSummary.mastery}%`, 'success');
      onMasteryUpdated();
      loadCards(topic.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to save review', 'error');
    }
  }

  const currentCard = cards[reviewIndex];

  return (
    <Modal open={open} title={topic ? `Flashcards · ${topic.name}` : 'Flashcards'} onClose={onClose}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <Button variant={tab === 'deck' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('deck')}>
          <Layers size={14} />
          Deck ({cards.length})
        </Button>
        <Button
          variant={tab === 'review' ? 'primary' : 'secondary'}
          size="sm"
          disabled={!cards.length}
          onClick={startReview}
        >
          Start Review
        </Button>
      </div>

      {tab === 'deck' ? (
        <div style={{ display: 'grid', gap: 14 }}>
          <form onSubmit={addCard} style={{ display: 'grid', gap: 10 }}>
            <input
              className="input"
              placeholder="Question or prompt..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={400}
              required
            />
            <textarea
              className="textarea"
              placeholder="Answer or key explanation..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              maxLength={1000}
              style={{ minHeight: 62 }}
              required
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" size="sm" disabled={adding}>
                <Plus size={14} />
                {adding ? 'Adding...' : 'Add card'}
              </Button>
            </div>
          </form>

          {loading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading flashcards...</p>
          ) : !cards.length ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: '12px 0' }}>
              No flashcards yet. Add Q&amp;A cards above to test yourself.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {cards.map((card) => (
                <div
                  key={card.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-app)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 13, display: 'block' }}>{card.question}</b>
                    <small style={{ color: 'var(--text-secondary)', fontSize: 12, display: 'block', marginTop: 3 }}>
                      {card.answer}
                    </small>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <Badge tone={card.confidence >= 75 ? 'success' : 'neutral'}>{card.confidence}%</Badge>
                    <Button variant="ghost" size="icon" onClick={() => deleteCard(card.id)} aria-label="Delete card">
                      <Trash2 size={14} color="var(--text-muted)" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : summary ? (
        <div style={{ textAlign: 'center', padding: '16px 8px', display: 'grid', gap: 12 }}>
          <span className="eyebrow">Review Complete</span>
          <h2 style={{ fontSize: 24 }}>
            {summary.knownCount} / {summary.reviewedCount} recalled
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
            Topic mastery updated to <strong>{summary.mastery}%</strong>.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 6 }}>
            <Button variant="secondary" onClick={startReview}>
              <RotateCcw size={14} />
              Review again
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : currentCard ? (
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
            <span>
              Card {reviewIndex + 1} of {cards.length}
            </span>
            <span>Click card to flip</span>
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
            <strong style={{ fontSize: 15.5, fontWeight: 600 }}>
              {flipped ? currentCard.answer : currentCard.question}
            </strong>
          </button>

          {flipped ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Button variant="secondary" onClick={() => recordAnswer(false)}>
                <X size={15} color="var(--danger)" />
                Needs review
              </Button>
              <Button onClick={() => recordAnswer(true)}>
                <Check size={15} />
                Got it
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setFlipped(true)}>
              Show Answer
            </Button>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
