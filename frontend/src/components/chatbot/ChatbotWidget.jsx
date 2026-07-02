import { useEffect, useMemo, useRef, useState } from 'react';
import { 
  X, Send, Sparkles, ChevronRight, Mic, Paperclip, Smile, Trash2,
  BookOpen, CalendarCheck, Award, FileText, CreditCard, Clock, Library, Bell, Calendar, GraduationCap 
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ChatMessage from './ChatMessage';
import TypingIndicator from './TypingIndicator';

const API = import.meta.env.VITE_CHATBOT_API || import.meta.env.VITE_API_URL || 'http://localhost:10000/api';
const STORAGE_KEY = 'erp-chatbot-history';
const DEFAULT_PROMPTS = [
  'Show my attendance',
  'Show my timetable',
  'Show my results',
  'Any pending fees?',
  'Show available courses',
  'Latest notices',
  'Upcoming exams',
  'Show my enrolled courses'
];

const GRID_ACTIONS = [
  { label: 'Courses', query: 'Show my enrolled courses', icon: BookOpen, color: 'text-violet-500 bg-violet-500/10 border-violet-500/20' },
  { label: 'Attendance', query: 'Show my attendance', icon: CalendarCheck, color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' },
  { label: 'Results', query: 'Show my test results', icon: Award, color: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  { label: 'Exams', query: 'Show my exam schedule', icon: FileText, color: 'text-rose-500 bg-rose-500/10 border-rose-500/20' },
  { label: 'Fees', query: 'Any pending fees?', icon: CreditCard, color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20' },
  { label: 'Timetable', query: 'Show my timetable', icon: Clock, color: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20' },
  { label: 'Library', query: 'Show my library status', icon: Library, color: 'text-blue-500 bg-blue-500/10 border-blue-500/20' },
  { label: 'Certificates', query: 'Show my certificates', icon: GraduationCap, color: 'text-purple-500 bg-purple-500/10 border-purple-500/20' },
  { label: 'Notices', query: 'Show latest notices', icon: Bell, color: 'text-orange-500 bg-orange-500/10 border-orange-500/20' },
  { label: 'Events', query: 'Show upcoming campus events', icon: Calendar, color: 'text-teal-500 bg-teal-500/10 border-teal-500/20' },
];

export default function ChatbotWidget() {
  const { user, isStudent } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [suggestions, setSuggestions] = useState(DEFAULT_PROMPTS);
  const [initialized, setInitialized] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    const handleOpenChatbot = () => setOpen(true);
    window.addEventListener('open-chatbot', handleOpenChatbot);
    return () => window.removeEventListener('open-chatbot', handleOpenChatbot);
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  };

  const persistMessages = (nextMessages) => {
    setMessages(nextMessages);
    if (user?.id) {
      localStorage.setItem(`${STORAGE_KEY}:${user.id}`, JSON.stringify(nextMessages));
    }
  };

  const loadStoredMessages = () => {
    if (!user?.id) return [];
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY}:${user.id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const loadGreeting = async () => {
    if (!isStudent || !user) {
      persistMessages([
        {
          role: 'assistant',
          content: 'Hi! How can I help you today?',
          timestamp: new Date().toISOString()
        }
      ]);
      setInitialized(true);
      return;
    }

    try {
      const res = await fetch(`${API}/context`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();

      if (res.ok) {
        const stored = loadStoredMessages();
        if (stored.length) {
          persistMessages(stored);
          setSuggestions(data.data?.suggestions || DEFAULT_PROMPTS);
          setInitialized(true);
          return;
        }

        // We don't automatically seed an assistant greeting here because we want the welcome screen grid 
        // to render if messages are empty! 
        // Let's seed context suggestions but keep messages empty initially if no history.
        setSuggestions(data.data?.suggestions || DEFAULT_PROMPTS);
      }
    } catch {
      // Fallback silently to empty/welcome screen
    } finally {
      setInitialized(true);
    }
  };

  useEffect(() => {
    if (open && !initialized) {
      loadGreeting();
    }
  }, [open, initialized, isStudent, user]);

  useEffect(() => {
    setInitialized(false);
    setMessages([]);
    setSuggestions(DEFAULT_PROMPTS);
  }, [user?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const send = async (overrideText = null) => {
    const question = (overrideText || text).trim();
    if (!question || loading) return;

    if (!isStudent) {
      setMessages((current) => [
        ...current,
        { role: 'user', content: question, timestamp: new Date().toISOString() },
        {
          role: 'assistant',
          content: 'The AI student assistant is available for student accounts only.',
          timestamp: new Date().toISOString()
        }
      ]);
      setText('');
      return;
    }

    setText('');
    const nextMessages = [
      ...messages,
      { role: 'user', content: question, timestamp: new Date().toISOString() }
    ];
    persistMessages(nextMessages);
    setLoading(true);

    try {
      const res = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          user_id: user?.id,
          message: question,
          question,
          history: nextMessages.slice(-12)
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Unable to get a response');
      }

      persistMessages([
        ...nextMessages,
        {
          role: 'assistant',
          content: data.answer || data.reply || 'No response',
          timestamp: new Date().toISOString()
        }
      ]);
      setSuggestions(data.suggestions || DEFAULT_PROMPTS);
    } catch (error) {
      persistMessages([
        ...nextMessages,
        {
          role: 'assistant',
          content: error.message || 'Unable to connect to chatbot',
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickActions = useMemo(() => suggestions.slice(0, 8), [suggestions]);

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        className="fixed bottom-6 right-6 z-[100] rounded-full bg-gradient-to-br from-[#5F4BF2] to-[#7C3AED] text-white p-4 shadow-[0_0_20px_rgba(95,75,242,0.45)] hover:shadow-[0_0_30px_rgba(95,75,242,0.65)] hover:scale-105 active:scale-95 transition-all duration-300"
        aria-label="Open AI assistant"
      >
        {open ? <X className="w-6 h-6 transition-transform duration-300 rotate-90" /> : <Sparkles className="w-6 h-6 animate-pulse" />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-[100] w-[25rem] max-w-[calc(100vw-1.5rem)] h-[36rem] bg-background/95 backdrop-blur-xl border border-border/80 rounded-[2.2rem] shadow-[0_20px_50px_rgba(95,75,242,0.15)] flex flex-col overflow-hidden animate-slideUp">
          
          {/* Header */}
          <div className="p-5 bg-gradient-to-r from-[#5F4BF2] via-[#7C3AED] to-[#4F46E5] text-white relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-white/10 shadow-inner backdrop-blur-md">
                  <Sparkles className="w-5 h-5 text-white animate-pulse" />
                </div>
                <div>
                  <div className="font-bold text-[16px] tracking-wide leading-none">EduERP Assistant</div>
                  <div className="text-[11px] text-white/70 mt-1.5 font-medium">Powered by Premium AI Context</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setMessages([]);
                    if (user?.id) {
                      localStorage.removeItem(`${STORAGE_KEY}:${user.id}`);
                    }
                  }}
                  title="Clear history"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                >
                  <Trash2 className="w-4.5 h-4.5" />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  title="Close Assistant"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
            </div>
            {isStudent && user?.name && (
              <div className="text-[11px] font-normal text-white/85 mt-3 flex items-center gap-1.5 bg-black/10 px-2.5 py-1 rounded-full w-max">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping"></span>
                <span>Active Student: {user.name}</span>
              </div>
            )}
          </div>

          {/* Messages Container or Welcome Grid */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-background to-muted/10">
            {messages.length === 0 ? (
              <div className="flex flex-col h-full py-2">
                {/* Welcome Heading */}
                <div className="text-center mt-3 mb-5">
                  <h3 className="text-xl font-bold text-foreground">
                    Hello, {user?.name?.split(' ')[0] || 'Student'} 👋
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    How can I assist your studies and ERP duties today?
                  </p>
                </div>

                {/* Grid layout */}
                <div className="grid grid-cols-2 gap-2.5 px-1 pb-4">
                  {GRID_ACTIONS.map((action) => {
                    const IconComponent = action.icon;
                    return (
                      <button
                        key={action.label}
                        onClick={() => send(action.query)}
                        className={`flex items-center gap-3 p-3 rounded-2xl border text-left bg-card hover:bg-muted/30 transition-all duration-300 group shadow-sm hover:scale-[1.02] hover:shadow-md`}
                      >
                        <div className={`p-2 rounded-xl shrink-0 transition-transform duration-300 group-hover:scale-110 ${action.color}`}>
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-foreground group-hover:text-[#5F4BF2] transition-colors">{action.label}</div>
                          <div className="text-[9px] text-muted-foreground mt-0.5 font-medium line-clamp-1">Quick stats & updates</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message, index) => (
                  <ChatMessage key={`${message.timestamp}-${index}`} {...message} />
                ))}
                {loading && <TypingIndicator />}
              </>
            )}
          </div>

          {/* Suggestions List (shown when context is active) */}
          {messages.length > 0 && quickActions.length > 0 && (
            <div className="px-4 py-2 border-t border-border/50 bg-muted/15">
              <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                {quickActions.map((item) => (
                  <button
                    key={item}
                    onClick={() => send(item)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground/80 hover:text-foreground hover:border-[#5F4BF2]/40 hover:bg-[#5F4BF2]/5 transition-all shadow-sm"
                  >
                    <span className="truncate max-w-[150px]">{item}</span>
                    <ChevronRight className="w-3 h-3 text-[#5F4BF2] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Input Area */}
          <div className="p-4 border-t border-border/80 bg-background flex flex-col gap-2">
            <div className="relative flex items-center bg-muted/40 rounded-full border border-border/85 px-4 py-2 focus-within:ring-2 focus-within:ring-[#5F4BF2]/20 focus-within:border-[#5F4BF2]/40 transition-all">
              
              {/* Emojis Button (Cosmetic) */}
              <button 
                type="button" 
                title="Add emoji"
                className="text-muted-foreground/60 hover:text-foreground/80 transition-colors p-1"
              >
                <Smile className="w-4.5 h-4.5" />
              </button>

              {/* Upload Button (Cosmetic) */}
              <button 
                type="button" 
                title="Attach file"
                className="text-muted-foreground/60 hover:text-foreground/80 transition-colors p-1"
              >
                <Paperclip className="w-4.5 h-4.5" />
              </button>

              <input
                className="flex-1 bg-transparent border-0 outline-none text-sm placeholder:text-muted-foreground/60 px-2.5 py-1 text-foreground"
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && send()}
                placeholder={isStudent ? 'Ask about attendance, events, library...' : 'Student accounts only'}
                disabled={loading || !isStudent}
              />

              {/* Mic Button (Cosmetic) */}
              <button 
                type="button" 
                title="Voice input"
                className="text-muted-foreground/60 hover:text-[#5F4BF2] hover:bg-[#5F4BF2]/10 rounded-full p-1.5 transition-all duration-300"
              >
                <Mic className="w-4.5 h-4.5" />
              </button>

              {/* Send Button */}
              <button 
                onClick={() => send()} 
                aria-label="Send message" 
                disabled={loading || !text.trim()}
                className={`ml-2 h-8 w-8 rounded-full text-white flex items-center justify-center transition-all duration-300 shrink-0 ${
                  text.trim() && !loading
                    ? 'bg-gradient-to-r from-[#5F4BF2] to-[#7C3AED] hover:scale-105 active:scale-95 shadow-md shadow-[#5F4BF2]/25'
                    : 'bg-muted-foreground/35 cursor-not-allowed'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
