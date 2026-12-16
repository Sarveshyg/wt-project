import React from 'react';
import { Badge } from './ui/Badge.tsx';
import { Modal } from './ui/Modal.tsx';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + K / Cmd + K', description: 'Open Command Palette' },
  { keys: '?', description: 'Show Keyboard Shortcuts' },
  { keys: 'Esc', description: 'Close active modal or palette' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <Modal open={open} title="Keyboard Shortcuts" onClose={onClose}>
      <div style={{ display: 'grid', gap: 10 }}>
        {SHORTCUTS.map((item) => (
          <div
            key={item.keys}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-app)',
            }}
          >
            <span style={{ fontSize: 13.5 }}>{item.description}</span>
            <Badge tone="neutral">{item.keys}</Badge>
          </div>
        ))}
      </div>
    </Modal>
  );
}
