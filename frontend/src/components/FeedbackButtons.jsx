import React, { useState } from 'react';

const FeedbackButtons = ({ messageId, onFeedback, currentRating }) => {
  const [submitted, setSubmitted] = useState(!!currentRating);
  const [activeRating, setActiveRating] = useState(currentRating || null);

  const handleFeedback = (rating) => {
    if (submitted) return;
    setActiveRating(rating);
    setSubmitted(true);
    if (onFeedback) onFeedback(messageId, rating);
  };

  if (submitted) {
    return (
      <div className="flex items-center gap-1.5 mt-2 animate-fade-in">
        <span className="text-xs text-gray-400">
          {activeRating === 1 ? '👍' : '👎'} Thanks for your feedback!
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 mt-2" role="group" aria-label="Rate this response">
      <span className="text-xs text-gray-400 mr-0.5">Was this helpful?</span>
      <button
        onClick={() => handleFeedback(1)}
        className="p-1 rounded-md text-gray-400 hover:text-green-600 hover:bg-green-50 transition-all duration-150 active:scale-90"
        aria-label="Thumbs up – helpful"
        title="Helpful"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905a3.61 3.61 0 01-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"
          />
        </svg>
      </button>
      <button
        onClick={() => handleFeedback(-1)}
        className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all duration-150 active:scale-90"
        aria-label="Thumbs down – not helpful"
        title="Not helpful"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018c.163 0 .326.02.485.06L17 4m-7 10v2a2 2 0 002 2h.095c.5 0 .905-.405.905-.904a3.61 3.61 0 01.608-2.006L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5"
          />
        </svg>
      </button>
    </div>
  );
};

export default FeedbackButtons;
