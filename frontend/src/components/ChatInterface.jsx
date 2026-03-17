import React from 'react';
import useChat from '../hooks/useChat';
import Header from './Header';
import MessageList from './MessageList';
import InputBox from './InputBox';
import ErrorAlert from './ErrorAlert';

const ChatInterface = () => {
  const {
    messages,
    isLoading,
    error,
    feedbackMap,
    sendMessage,
    clearConversation,
    submitFeedback,
    clearError,
  } = useChat();

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-gray-50 to-gray-100">
      <Header
        onClearConversation={clearConversation}
        hasMessages={messages.length > 0}
      />

      <main className="flex-1 overflow-hidden flex flex-col max-w-4xl w-full mx-auto">
        <MessageList
          messages={messages}
          isLoading={isLoading}
          onFeedback={submitFeedback}
          feedbackMap={feedbackMap}
        />

        {error && (
          <ErrorAlert message={error} onDismiss={clearError} />
        )}

        <InputBox onSend={sendMessage} isLoading={isLoading} />
      </main>
    </div>
  );
};

export default ChatInterface;
