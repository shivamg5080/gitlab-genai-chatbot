import React from 'react';

const GitLabIcon = () => (
  <svg
    viewBox="0 0 380 380"
    xmlns="http://www.w3.org/2000/svg"
    className="w-8 h-8"
    aria-hidden="true"
  >
    <path
      d="M282.83 170.73l-.27-.69-26.14-68.22a6.81 6.81 0 00-2.62-3.27 7 7 0 00-8.12.43 7 7 0 00-2.36 3.93l-17.69 54H154.55l-17.68-54a6.86 6.86 0 00-2.36-3.93 7 7 0 00-8.12-.43 6.85 6.85 0 00-2.62 3.27l-26.19 68.19-.26.69a48.54 48.54 0 0016.1 56.1l.09.07.24.17 39.82 29.82 19.7 14.91 12 9.06a8.07 8.07 0 009.76 0l12-9.06 19.7-14.91 40.06-30 .1-.08a48.56 48.56 0 0016.08-56.12z"
      fill="#FC6D26"
    />
  </svg>
);

const Header = ({ onClearConversation, hasMessages }) => {
  return (
    <header className="bg-white border-b border-gray-200 shadow-sm flex-shrink-0">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 bg-orange-50 rounded-xl border border-orange-100">
            <GitLabIcon />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900 leading-tight">
              {process.env.REACT_APP_APP_NAME || 'GitLab AI Assistant'}
            </h1>
            <p className="text-xs text-gray-500 leading-tight">
              Ask questions about GitLab Handbook &amp; Direction
            </p>
          </div>
        </div>

        {hasMessages && (
          <button
            onClick={onClearConversation}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors duration-150"
            title="Start a new conversation"
          >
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
                d="M12 4v16m8-8H4"
              />
            </svg>
            New Chat
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
