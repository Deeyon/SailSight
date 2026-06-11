import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '../api';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface Props {
  race: string;
  team: string | null;
  timestampIdx: number;
}

export default function Chatbot({ race, team, timestampIdx }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Ask me about anything about win probabilities, dirty air, or why a team is winning or losing.' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const q = input.trim();
    setInput('');
    setMessages(m => [...m, { role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await api.chat(q, race, team || undefined, timestampIdx);
      setMessages(m => [...m, { role: 'assistant', text: res.response }]);
    } catch {
      setMessages(m => [...m, { role: 'assistant', text: 'Connection error. Is the backend running?' }]);
    }
    setLoading(false);
  };

  const quickQuestions = [
    'Why is this team losing?',
    'What changed their probability?',
    'Who has the most dirty air?',
  ];

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
          width: 52, height: 52, borderRadius: '50%',
          background: '#e4002b', border: 'none', cursor: 'pointer',
          boxShadow: '0 4px 20px rgba(228,0,43,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 22, color: '#fff', transition: 'transform 0.2s',
        }}
        onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.1)')}
        onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
        title="Race Intelligence Chat"
      >
        💬
      </button>

      {open && (
        <div style={{
          position: 'fixed', bottom: 88, right: 24, zIndex: 999,
          width: 360, height: 480,
          background: '#111d35', border: '1px solid #1e3a5f',
          borderRadius: 8, display: 'flex', flexDirection: 'column',
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
        }}>
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid #1e3a5f',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#00d4ff' }}>Race Intelligence</span>
            <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: '#6b8299', cursor: 'pointer', fontSize: 18 }}>×</button>
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
            {messages.map((m, i) => (
              <div key={i} style={{
                marginBottom: 10, padding: '8px 12px', borderRadius: 6, fontSize: 13, lineHeight: 1.5,
                background: m.role === 'user' ? '#1e3a5f' : '#0d1f3c',
                color: '#f0f4f8', alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                overflowWrap: 'anywhere',
              }}
                className="chat-message"
              >
                {m.role === 'assistant' ? (
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                ) : (
                  m.text
                )}
              </div>
            ))}
            {loading && <div style={{ color: '#6b8299', fontSize: 12 }}>Analyzing...</div>}
            <div ref={bottomRef} />
          </div>

          <div style={{ padding: '8px 12px', display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #1e3a5f' }}>
            {quickQuestions.map(q => (
              <button key={q} onClick={() => { setInput(q); }}
                style={{
                  fontSize: 10, padding: '4px 8px', borderRadius: 12,
                  background: '#1e3a5f', border: 'none', color: '#6b8299', cursor: 'pointer',
                }}>
                {q}
              </button>
            ))}
          </div>

          <div style={{ padding: '8px 12px', display: 'flex', gap: 8, borderTop: '1px solid #1e3a5f' }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && send()}
              placeholder="Ask about race state..."
              style={{
                flex: 1, background: '#0a1628', border: '1px solid #1e3a5f',
                borderRadius: 4, padding: '8px 12px', color: '#f0f4f8', fontSize: 13, outline: 'none',
              }}
            />
            <button onClick={send} disabled={loading} style={{
              background: '#e4002b', border: 'none', borderRadius: 4,
              padding: '8px 14px', color: '#fff', cursor: 'pointer', fontSize: 13,
            }}>
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
