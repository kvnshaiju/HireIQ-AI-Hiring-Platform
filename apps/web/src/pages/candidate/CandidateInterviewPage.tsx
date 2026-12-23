import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { PageLayout } from '../../components/layout/PageLayout';
import { Card, CardContent } from '../../components/ui/Card';

interface Message {
  role: 'assistant' | 'user';
  content: string;
  timestamp: Date;
}

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:3001';

// If no interview ID in URL, show the "no active interview" state
const NoActiveInterview: React.FC = () => (
  <PageLayout title="Interviews">
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <span className="text-5xl mb-4">🎤</span>
      <h2 className="text-xl font-semibold text-gray-900">No Active Interview</h2>
      <p className="mt-2 text-sm text-gray-500 max-w-sm">
        When a recruiter schedules an AI interview for you, a link will appear here and in your email.
      </p>
      <Link to="/portal/applications" className="mt-4 text-sm text-brand-600 hover:underline">
        Check your applications →
      </Link>
    </div>
  </PageLayout>
);

export const CandidateInterviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  if (!id) return <NoActiveInterview />;

  return <InterviewChat id={id} />;
};

const InterviewChat: React.FC<{ id: string }> = ({ id }) => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentBotMsgRef = useRef('');

  useEffect(() => {
    const token = localStorage.getItem('hireiq_token');
    if (!token) return;

    const ws = new WebSocket(`${WS_URL}/api/v1/interviews/${id}/stream?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => setIsConnected(true);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data) as { type: string; content?: string; evaluationId?: string };

      if (msg.type === 'interviewer_chunk' && msg.content) {
        setIsTyping(false);
        currentBotMsgRef.current += msg.content;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant') {
            return [...prev.slice(0, -1), { ...last, content: currentBotMsgRef.current }];
          }
          return [...prev, { role: 'assistant', content: currentBotMsgRef.current, timestamp: new Date() }];
        });
      } else if (msg.type === 'interviewer_done') {
        currentBotMsgRef.current = '';
        setIsTyping(false);
      } else if (msg.type === 'interview_complete') {
        setIsComplete(true);
      }
    };

    ws.onclose = () => setIsConnected(false);
    ws.onerror = () => setIsConnected(false);
    return () => ws.close();
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const sendMessage = () => {
    if (!input.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const content = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content, timestamp: new Date() }]);
    setIsTyping(true);
    wsRef.current.send(JSON.stringify({ type: 'candidate_message', content }));
  };

  const endInterview = () => {
    wsRef.current?.send(JSON.stringify({ type: 'end_interview' }));
    setShowEndConfirm(false);
  };

  if (isComplete) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="max-w-md text-center p-8">
          <div className="text-6xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Interview Complete!</h1>
          <p className="text-gray-500 mb-6">
            Great job! Your responses have been recorded and will be reviewed by the hiring team. You'll hear back soon.
          </p>
          <Button onClick={() => navigate('/portal/applications')} className="w-full">
            View My Applications
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-gray-50">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500">
            <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-gray-900">HireIQ AI Interviewer</p>
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-green-500' : 'bg-gray-400'}`} />
              {isConnected ? 'Connected' : 'Connecting...'}
            </p>
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => setShowEndConfirm(true)}>
          End Interview
        </Button>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 max-w-3xl mx-auto w-full">
        {messages.length === 0 && isConnected && (
          <div className="text-center text-sm text-gray-400 py-8">
            The interviewer will greet you shortly...
          </div>
        )}

        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="mr-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-500 self-end">
                <span className="text-xs text-white font-bold">AI</span>
              </div>
            )}
            <div className={`max-w-lg rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'bg-brand-500 text-white rounded-br-sm'
                : 'bg-white border border-border text-gray-800 rounded-bl-sm shadow-sm'
            }`}>
              {msg.content}
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex justify-start">
            <div className="mr-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-500 self-end">
              <span className="text-xs text-white font-bold">AI</span>
            </div>
            <div className="rounded-2xl rounded-bl-sm bg-white border border-border px-4 py-3 shadow-sm">
              <div className="flex gap-1 items-center h-4">
                {[0, 150, 300].map((delay) => (
                  <span key={delay} className="h-2 w-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border bg-white px-4 py-4">
        <div className="flex gap-3 max-w-3xl mx-auto">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
            placeholder="Type your response and press Enter..."
            className="flex-1 rounded-xl border border-border px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            disabled={!isConnected}
          />
          <Button onClick={sendMessage} disabled={!input.trim() || !isConnected}>
            Send
          </Button>
        </div>
        <p className="text-center text-xs text-gray-400 mt-2">
          This interview is being recorded and evaluated by AI
        </p>
      </div>

      <Modal open={showEndConfirm} onClose={() => setShowEndConfirm(false)} title="End Interview?">
        <p className="text-sm text-gray-600 mt-1">
          Are you sure? Your responses so far will be saved and evaluated.
        </p>
        <div className="flex gap-3 mt-4">
          <Button variant="danger" className="flex-1" onClick={endInterview}>Yes, End</Button>
          <Button variant="ghost" className="flex-1" onClick={() => setShowEndConfirm(false)}>Continue</Button>
        </div>
      </Modal>
    </div>
  );
};
