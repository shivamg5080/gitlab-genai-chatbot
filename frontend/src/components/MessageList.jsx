import React, { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { format } from 'date-fns';
import LoadingSpinner from './LoadingSpinner';
import SourceAttribution from './SourceAttribution';
import FeedbackButtons from './FeedbackButtons';

const WelcomeScreen = () => (
  <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12 select-none">
    <div className="w-16 h-16 bg-gradient-to-br from-orange-400 to-orange-600 rounded-2xl flex items-center justify-center mb-5 shadow-lg">
      <span className="text-white text-2xl font-bold">AI</span>
    </div>
    <h2 className="text-2xl font-bold text-gray-800 mb-2">
      GitLab AI Assistant
    </h2>
    <p className="text-gray-500 max-w-sm mb-8 leading-relaxed">
      Ask anything about GitLab's Handbook, Direction, or engineering practices. I'll find the most relevant information for you.
    </p>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl">
      {[
        { icon: '📘', text: 'What is GitLab\'s mission?' },
        { icon: '🚀', text: 'How does GitLab handle remote work?' },
        { icon: '🔧', text: 'What is the GitLab development process?' },
        { icon: '🤝', text: 'How does GitLab approach diversity and inclusion?' },
      ].map(({ icon, text }) => (
        <div
          key={text}
          className="flex items-center gap-3 bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-600 text-left"
        >
          <span className="text-lg" aria-hidden="true">{icon}</span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  </div>
);

const UserMessage = ({ message }) => (
  <div className="flex justify-end gap-3 animate-fade-in">
    <div className="max-w-[75%] md:max-w-[65%]">
      <div className="bg-gradient-to-br from-orange-500 to-orange-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm">
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
      </div>
      <p className="text-xs text-gray-400 mt-1 text-right pr-1">
        {format(new Date(message.timestamp), 'HH:mm')}
      </p>
    </div>
    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-xs font-bold shadow-sm">
      You
    </div>
  </div>
);

const AssistantMessage = ({ message, onFeedback, feedbackRating }) => (
  <div className="flex items-start gap-3 animate-fade-in">
    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-xs font-bold shadow-sm">
      AI
    </div>
    <div className="max-w-[80%] md:max-w-[70%] min-w-0">
      <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
        <div className="markdown-content text-sm text-gray-800 leading-relaxed">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>

        {message.followUpQuestions && message.followUpQuestions.length > 0 && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <p className="text-xs font-medium text-gray-500 mb-2">Related questions:</p>
            <div className="flex flex-wrap gap-1.5">
              {message.followUpQuestions.map((q, i) => (
                <span
                  key={i}
                  className="text-xs bg-orange-50 text-orange-700 border border-orange-100 rounded-full px-2.5 py-1 cursor-default"
                >
                  {q}
                </span>
              ))}
            </div>
          </div>
        )}

        <SourceAttribution sources={message.sources} />
        <FeedbackButtons
          messageId={message.id}
          onFeedback={onFeedback}
          currentRating={feedbackRating}
        />
      </div>
      <p className="text-xs text-gray-400 mt-1 pl-1">
        {format(new Date(message.timestamp), 'HH:mm')}
      </p>
    </div>
  </div>
);

const MessageList = ({ messages, isLoading, onFeedback, feedbackMap }) => {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  if (messages.length === 0 && !isLoading) {
    return (
      <div className="flex-1 overflow-y-auto chat-scrollbar">
        <WelcomeScreen />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto chat-scrollbar px-4 py-6 space-y-5">
      {messages.map((message) =>
        message.role === 'user' ? (
          <UserMessage key={message.id} message={message} />
        ) : (
          <AssistantMessage
            key={message.id}
            message={message}
            onFeedback={onFeedback}
            feedbackRating={feedbackMap[message.id]}
          />
        )
      )}
      {isLoading && <LoadingSpinner />}
      <div ref={bottomRef} />
    </div>
  );
};

export default MessageList;
