import React, { useEffect } from 'react';
import type { LifeState, ReflectionDef } from '../types/game';

interface ReflectionCardProps {
  reflection: ReflectionDef;
  life: LifeState;
  autoDecide?: boolean;
  onChoose: (choiceId: string) => void;
}

export const ReflectionCard: React.FC<ReflectionCardProps> = ({
  reflection,
  life,
  autoDecide = false,
  onChoose,
}) => {
  const contextText = reflection.contextBuilder(life);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < reflection.choices.length) {
        e.preventDefault();
        onChoose(reflection.choices[idx].id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [reflection, onChoose]);

  return (
    <section
      className="inline-card-wrap"
      aria-label={`里程碑反思：${reflection.title}`}
      role="region"
    >
      <div className="reflection-card">
        <div className="card-header-meta">
          <span className="tag tag--pine">
            🌿 {reflection.age} 岁里程碑反思
          </span>
          <span>
            {life.year} 年{autoDecide ? ' · 自动抉择中…' : ''}
          </span>
        </div>

        <h2 className="card-title">{reflection.title}</h2>
        <div className="reflection-context">{contextText}</div>
        <p className="reflection-question">{reflection.question}</p>

        <div className="choices-list" role="group" aria-label="反思回答">
          {reflection.choices.map((choice, idx) => (
            <button
              key={choice.id}
              type="button"
              className="choice-btn"
              onClick={() => onChoose(choice.id)}
            >
              <span className="choice-label">
                {idx + 1}. {choice.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
