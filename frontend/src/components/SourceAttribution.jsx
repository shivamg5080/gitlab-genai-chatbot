import React, { useState } from 'react';

const confidenceBadge = (score) => {
  if (score >= 0.7) return { label: 'High', classes: 'bg-green-100 text-green-700' };
  if (score >= 0.5) return { label: 'Medium', classes: 'bg-yellow-100 text-yellow-700' };
  return { label: 'Low', classes: 'bg-gray-100 text-gray-600' };
};

const truncate = (text, maxLength = 160) => {
  if (!text || text.length <= maxLength) return text;
  return text.slice(0, maxLength).trimEnd() + '…';
};

const SourceAttribution = ({ sources }) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-orange-600 transition-colors group"
        aria-expanded={isOpen}
      >
        <svg
          className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        {isOpen ? 'Hide' : 'View'} {sources.length} source{sources.length !== 1 ? 's' : ''}
      </button>

      {isOpen && (
        <div className="mt-2 space-y-2 animate-fade-in">
          {sources.map((source, idx) => {
            const badge = confidenceBadge(source.score ?? source.confidence ?? 0);
            return (
              <div
                key={idx}
                className="bg-gray-50 border border-gray-200 rounded-xl p-3 hover:border-orange-200 hover:bg-orange-50/30 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-800 truncate">
                      {source.title || `Source ${idx + 1}`}
                    </p>
                    {source.url && (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-orange-600 hover:text-orange-700 hover:underline truncate block mt-0.5"
                      >
                        {source.url}
                      </a>
                    )}
                    {(source.snippet || source.content) && (
                      <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                        {truncate(source.snippet || source.content)}
                      </p>
                    )}
                  </div>
                  {(source.score !== undefined || source.confidence !== undefined) && (
                    <span
                      className={`flex-shrink-0 text-xs font-medium px-1.5 py-0.5 rounded-full ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SourceAttribution;
