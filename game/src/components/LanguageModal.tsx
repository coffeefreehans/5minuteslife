import React, { useEffect } from 'react';
import { useI18n } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import type { LanguageCode } from '../i18n/types';

interface LanguageModalProps {
  open: boolean;
  onClose: () => void;
}

export const LanguageModal: React.FC<LanguageModalProps> = ({ open, onClose }) => {
  const { language, setLanguage, t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelect = (code: LanguageCode) => {
    setLanguage(code);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Language Selection / 语言选择"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 540 }}>
        <header className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.14rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>🌐</span>
              <span>{t('nav.language')} / Language</span>
            </h2>
            <div className="editorial-kicker">GLOBAL ACCESSIBILITY · 12 LANGUAGES</div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onClose}
            aria-label="Close"
          >
            {t('nav.close')}
          </button>
        </header>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-soft)', lineHeight: 1.6, margin: 0 }}>
            {language === 'zh-Hans' || language === 'zh-Hant'
              ? '选择你习惯的语言体验《5分钟人生》。界面所有数值、国家地名与核心流程将即时切换。'
              : 'Select your preferred language. All metrics, country dossiers, and game interactions will update instantly.'}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 10,
              marginTop: 4,
            }}
          >
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isActive = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleSelect(lang.code)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm, 10px)',
                    border: isActive ? '2px solid var(--forest, #2E5A4C)' : '1px solid var(--rule, #E2D9C8)',
                    background: isActive ? 'var(--paper, #FAF6EE)' : 'var(--paper-elevated, #FFFDF9)',
                    boxShadow: isActive ? '0 2px 8px rgba(46, 90, 76, 0.15)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.borderColor = 'var(--forest, #2E5A4C)';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.borderColor = 'var(--rule, #E2D9C8)';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '1.4rem' }}>{lang.flag}</span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink)' }}>
                        {lang.nativeName}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                        {lang.name}
                      </div>
                    </div>
                  </div>
                  {isActive && (
                    <span
                      style={{
                        color: 'var(--forest, #2E5A4C)',
                        fontWeight: 800,
                        fontSize: '1.1rem',
                      }}
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
