import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
apiClient.interceptors.request.use(
  (config) => config,
  (error) => Promise.reject(error)
);

// Response interceptor for unified error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new Error('Request timed out. Please try again.'));
    }
    if (!error.response) {
      return Promise.reject(
        new Error('Unable to connect to the server. Please check your connection.')
      );
    }
    const message =
      error.response.data?.error ||
      error.response.data?.message ||
      `Server error (${error.response.status}). Please try again.`;
    return Promise.reject(new Error(message));
  }
);

/**
 * Send a chat message with optional conversation history.
 * @param {string} query - The user's question.
 * @param {Array} conversationHistory - Previous messages for context.
 * @returns {Promise<Object>} API response data.
 */
export const sendMessage = async (query, conversationHistory = []) => {
  const response = await apiClient.post('/chat', {
    query,
    conversation_history: conversationHistory,
  });
  return response.data;
};

/**
 * Submit feedback for a specific message.
 * @param {string} messageId - ID of the message being rated.
 * @param {number} rating - 1 for thumbs up, -1 for thumbs down.
 * @param {string} [comment] - Optional comment.
 * @returns {Promise<Object>} API response data.
 */
export const submitFeedback = async (messageId, rating, comment = '') => {
  // Backend expects 'up' or 'down', not a numeric rating
  const ratingValue = rating === 1 ? 'up' : 'down';
  const response = await apiClient.post('/chat/feedback', {
    message_id: messageId,
    rating: ratingValue,
    comment,
  });
  return response.data;
};

/**
 * Check the health/status of the backend API.
 * @returns {Promise<Object>} Health status data.
 */
export const checkHealth = async () => {
  const response = await apiClient.get('/health');
  return response.data;
};

const apiService = { sendMessage, submitFeedback, checkHealth };
export default apiService;
