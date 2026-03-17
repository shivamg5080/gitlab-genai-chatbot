import React from 'react';

const LoadingSpinner = () => {
  return (
    <div className="flex items-start gap-3 animate-fade-in">
      {/* Avatar */}
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-sm font-bold shadow-sm">
        AI
      </div>

      {/* Typing bubble */}
      <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="typing-dot w-2 h-2 rounded-full bg-orange-400 inline-block" />
          <span className="typing-dot w-2 h-2 rounded-full bg-orange-400 inline-block" />
          <span className="typing-dot w-2 h-2 rounded-full bg-orange-400 inline-block" />
        </div>
        <p className="text-xs text-gray-400 mt-1.5">Searching GitLab documentation…</p>
      </div>
    </div>
  );
};

export default LoadingSpinner;
