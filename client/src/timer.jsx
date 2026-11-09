import React, { useEffect, useRef, useState } from 'react';

function displayTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainingSeconds = (seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

export default function StudyTimer({ onUseDuration }) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!running) return undefined;
    intervalRef.current = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  function useDuration() {
    onUseDuration(Math.max(1, Math.ceil(elapsed / 60)));
    setRunning(false);
  }

  return <section className="timer-card"><div><span className="eyebrow">Focus timer</span><h2>{displayTime(elapsed)}</h2></div><div className="timer-actions"><button type="button" onClick={() => setRunning((value) => !value)}>{running ? 'Pause' : 'Start'}</button><button type="button" className="timer-secondary" onClick={() => { setRunning(false); setElapsed(0); }}>Reset</button><button type="button" className="timer-use" onClick={useDuration} disabled={elapsed === 0}>Use Duration</button></div></section>;
}
