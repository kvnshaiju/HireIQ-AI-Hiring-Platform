import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';

interface Message {
  role: 'assistant' | 'user';
  content: string;
  timestamp: Date;
}

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:3001';

export const InterviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [evaluationId, setEvaluationId] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentBotMsgRef = useRef('');

  useEffect(() => {
    const token = localStorage.getItem('hireiq_token');
    if (!token || !id) return;

    const ws = new WebSocket(`${WS_URL}/api/v1/interviews/${id}/stream?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => setIsConnected(true);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data) as {
        type: string;
        content?: string;
        evaluationId?: string;
        message?: string;
      };

      if (msg.type === 'interviewer_chunk' && msg.content) {
        setIsTyping(false);
        currentBotMsgRef.current += msg.content;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && !last.content.endsWith('…')) {
            return [
              ...prev.slice(0, -1),
              { ...last, content: currentBotMsgRef.current },
            ];
          }
          return [
            ...prev,
            { role: 'assistant', content: currentBotMsgRef.current, timestamp: new Date() },
          ];
        });
      } else if (msg.type === 'interviewer_done') {
        currentBotMsgRef.current = '';
        setIsTyping(false);
      } else if (msg.type === 'interview_complete') {
        setIsComplete(true);
        setEvaluationId(msg.evaluationId ?? null);
      } else if (msg.type === 'error') {
        console.error('Interview error:', msg.message);
      }
    };

    ws.onclose = () => setIsConnected(false);
    ws.onerror = () => setIsConnected(false);

    return () => ws.close();
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = () => {
    if (!input.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    const content = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content, timestamp: new Date() }]);
    setIsTyping(true);

    wsRef.current.send(JSON.stringify({ type: 'candidate_message', content }));
  };

  const endInterview = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'end_interview' }));
    }
    setShowEndConfirm(false);
  };

  if (isComplete) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="max-w-md text-center p-8">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 mx-auto">
            <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Interview Complete!</h1>
          <p className="text-gray-500 mb-6">
            Thank you for completing the interview. Your responses have been recorded and will be reviewed by the hiring team.
          </p>
          {evaluationId && (
            <p className="text-sm text-gray-400 mb-4">Evaluation ID: {evaluationId}</p>
          )}
          <Button onClick={() => navigate('/dashboard')}>Return to Dashboard</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-gray-50">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border bg-white px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500">
            <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-gray-900">HireIQ AI Interviewer</p>
            <p className="text-xs text-gray-500">
              {isConnected ? (
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                  Connected
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                  Connecting...
                </span>
              )}
            </p>
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => setShowEndConfirm(true)}>
          End Interview
        </Button>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {messages.length === 0 && !isConnected && (
          <div className="flex justify-center py-8">
            <Spinner size="lg" />
          </div>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="mr-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-500">
                <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
                </svg>
              </div>
            )}
            <div
              className={`max-w-lg rounded-2xl px-4 py-3 text-sm ${
                msg.role === 'user'
                  ? 'bg-brand-500 text-white rounded-br-sm'
                  : 'bg-white border border-border text-gray-800 rounded-bl-sm shadow-sm'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex justify-start">
            <div className="mr-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-500">
              <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
              </svg>
            </div>
            <div className="rounded-2xl rounded-bl-sm bg-white border border-border px-4 py-3 shadow-sm">
              <div className="flex gap-1">
                <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border bg-white px-4 py-4">
        <div className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
            placeholder="Type your response..."
            className="flex-1 rounded-xl border border-border px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            disabled={!isConnected}
          />
          <Button onClick={sendMessage} disabled={!input.trim() || !isConnected}>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            Send
          </Button>
        </div>
      </div>

      {/* End Interview Confirmation */}
      <Modal
        open={showEndConfirm}
        onClose={() => setShowEndConfirm(false)}
        title="End Interview?"
        description="Are you sure you want to end the interview? Your responses will be saved and evaluated."
      >
        <div className="flex gap-3 mt-4">
          <Button variant="danger" className="flex-1" onClick={endInterview}>
            Yes, End Interview
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => setShowEndConfirm(false)}>
            Continue
          </Button>
        </div>
      </Modal>
    </div>
  );
};
