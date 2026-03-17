import { useState, useCallback, useRef } from 'react';
import { sendMessage as apiSendMessage, submitFeedback as apiSubmitFeedback } from '../services/apiService';

const generateId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const buildConversationHistory = (messages) =>
  messages.map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));

/**
 * Custom hook managing the full chat session state and actions.
 */
const useChat = () => {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [conversationId] = useState(() => generateId());
  const [feedbackMap, setFeedbackMap] = useState({});
  const abortControllerRef = useRef(null);

  const clearError = useCallback(() => setError(null), []);

  const sendMessage = useCallback(async (query) => {
    if (!query.trim() || isLoading) return;

    const userMessage = {
      id: generateId(),
      role: 'user',
      content: query.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);
    setError(null);

    try {
      // Limit context to last 10 messages (including the current user message)
      // to stay within reasonable API request sizes
      const history = buildConversationHistory(
        messages.concat(userMessage).slice(-10)
      );

      const data = await apiSendMessage(query.trim(), history);

      const assistantMessage = {
        id: data.message_id || generateId(),
        role: 'assistant',
        content: data.answer || data.response || '',
        sources: data.sources || [],
        confidence: data.confidence ?? null,
        followUpQuestions: data.follow_up_questions || [],
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
      // Remove the optimistically added user message on hard failure
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, messages]);

  const clearConversation = useCallback(() => {
    setMessages([]);
    setError(null);
    setFeedbackMap({});
  }, []);

  const submitFeedback = useCallback(async (messageId, rating) => {
    // Optimistically update UI
    setFeedbackMap((prev) => ({ ...prev, [messageId]: rating }));
    try {
      await apiSubmitFeedback(messageId, rating);
    } catch {
      // Silently fail – feedback is non-critical
    }
  }, []);

  return {
    messages,
    isLoading,
    error,
    conversationId,
    feedbackMap,
    sendMessage,
    clearConversation,
    submitFeedback,
    clearError,
  };
};

export default useChat;
