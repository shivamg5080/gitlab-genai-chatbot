import React, { useState, useRef, useEffect, useCallback } from 'react';

const MAX_CHARS = 2000;

const SAMPLE_QUESTIONS = [
  'What is GitLab\'s mission and values?',
  'How does GitLab approach remote work?',
  'What is the GitLab product roadmap?',
  'How does GitLab handle code review?',
];

const InputBox = ({ onSend, isLoading }) => {
  const [value, setValue] = useState('');
  const textareaRef = useRef(null);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const handleSubmit = useCallback(
    (e) => {
      e?.preventDefault();
      const trimmed = value.trim();
      if (!trimmed || isLoading || trimmed.length > MAX_CHARS) return;
      onSend(trimmed);
      setValue('');
    },
    [value, isLoading, onSend]
  );

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSampleClick = (question) => {
    if (isLoading) return;
    setValue(question);
    textareaRef.current?.focus();
  };

  const remaining = MAX_CHARS - value.length;
  const isOverLimit = remaining < 0;
  const canSubmit = value.trim().length > 0 && !isLoading && !isOverLimit;

  return (
    <div className="flex-shrink-0 border-t border-gray-200 bg-white px-4 pt-3 pb-4">
      {/* Sample questions */}
      {value === '' && (
        <div className="flex flex-wrap gap-2 mb-3">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => handleSampleClick(q)}
              disabled={isLoading}
              className="text-xs text-gray-600 bg-gray-100 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 border border-gray-200 rounded-full px-3 py-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Input form */}
      <form onSubmit={handleSubmit} className="relative">
        <div
          className={`flex items-end gap-2 bg-gray-50 border rounded-2xl px-4 py-3 transition-colors focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100 ${
            isOverLimit ? 'border-red-400' : 'border-gray-300'
          }`}
        >
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about GitLab documentation…"
            disabled={isLoading}
            rows={1}
            aria-label="Chat message"
            className="flex-1 bg-transparent resize-none outline-none text-sm text-gray-800 placeholder-gray-400 max-h-40 disabled:opacity-60 leading-relaxed"
          />

          <div className="flex items-center gap-2 flex-shrink-0 pb-0.5">
            {/* Character counter - only show when user is typing */}
            {value.length > 0 && (
              <span
                className={`text-xs tabular-nums ${
                  isOverLimit ? 'text-red-500 font-medium' : 'text-gray-400'
                }`}
              >
                {remaining}
              </span>
            )}

            {/* Send button */}
            <button
              type="submit"
              disabled={!canSubmit}
              aria-label="Send message"
              className={`flex items-center justify-center w-8 h-8 rounded-xl transition-all duration-150 ${
                canSubmit
                  ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-sm active:scale-95'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              {isLoading ? (
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>

        <p className="text-xs text-gray-400 mt-1.5 pl-1">
          Press <kbd className="px-1 py-0.5 text-xs bg-gray-100 border border-gray-300 rounded">Enter</kbd> to send,{' '}
          <kbd className="px-1 py-0.5 text-xs bg-gray-100 border border-gray-300 rounded">Shift+Enter</kbd> for newline
        </p>
      </form>
    </div>
  );
};

export default InputBox;
