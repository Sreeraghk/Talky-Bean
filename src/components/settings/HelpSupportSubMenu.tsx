import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquareText,
  Send,
  Loader2,
  AlertTriangle,
  ShieldAlert,
  FilePlus2,
  Ticket,
  ChevronRight,
  RotateCcw,
  Lock,
  Sparkles,
  LogIn
} from 'lucide-react';
import {
  SupportChatService,
  SupportChatMessage,
  SupportSessionStatus
} from '../../services/SupportChatService';
import { cn } from '../../lib/utils';

interface HelpSupportSubMenuProps {
  currentUser: any;
  onOpenSupportModal: (initialView: 'list' | 'create') => void;
  onLoginClick: () => void;
}

const QUICK_PROMPTS = [
  'Check my subscription validity',
  'Show my payment status',
  'Check my referral discount status',
  'Track my support tickets',
  'Fix microphone or audio glitch',
  'How do Talky Bean features work?'
];

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const HelpSupportSubMenu: React.FC<HelpSupportSubMenuProps> = ({
  currentUser,
  onOpenSupportModal,
  onLoginClick
}) => {
  const [chatExpanded, setChatExpanded] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [status, setStatus] = useState<SupportSessionStatus>('OPEN');
  const [warningCount, setWarningCount] = useState<number>(0);
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [initializing, setInitializing] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatExpanded && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, chatExpanded, sending]);

  const openOrInitChat = async (forceNew = false) => {
    if (!currentUser) {
      onLoginClick();
      return;
    }
    setChatExpanded(true);
    setInitializing(true);
    setErrorMsg('');
    try {
      const data = await SupportChatService.startOrResumeSession({
        forceNew,
        displayName: currentUser.displayName || undefined
      });
      setSessionId(data.sessionId);
      setStatus(data.status);
      setWarningCount(data.warningCount);
      setMessages(data.messages || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to connect to Talky Bean Support Assistant.');
    } finally {
      setInitializing(false);
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const clean = (textOverride ?? inputText).trim();
    if (!clean || sending || !sessionId || status !== 'OPEN') return;

    const optimisticUserMsg: SupportChatMessage = {
      id: `local_${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: Date.now()
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (!textOverride) setInputText('');
    setSending(true);
    setErrorMsg('');

    try {
      const res = await SupportChatService.sendMessage({
        sessionId,
        message: clean,
        displayName: currentUser?.displayName || undefined
      });
      setStatus(res.status);
      setWarningCount(res.warningCount);
      setMessages(res.messages);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to deliver message. Please try again.');
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const isClosed = status !== 'OPEN';

  return (
    <div className="space-y-5 text-left">
      {/* 1. HIGHEST PROMINENCE: IN-APP AI CUSTOMER SUPPORT CHATBOT */}
      <div className="rounded-3xl border border-[#FF6B00]/35 bg-[#0B0D10] text-white shadow-lg overflow-hidden">
        {/* Top Highlighted Header Banner */}
        <div className="p-5 sm:p-6 bg-gradient-to-br from-[#FF6B00]/20 via-[#12151B] to-[#0B0D10]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#FF6B00] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#FF6B00]/25">
                <MessageSquareText size={22} />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-[#FF8533]">
                  Instant 24/7 Account Assistance
                </p>
                <h4 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  Talky Bean Support Assistant
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed max-w-xl">
                  Ask about your payments, referral discounts, subscription validity, support tickets, product features, or quick glitch fixes.
                </p>
              </div>
            </div>

            {!chatExpanded ? (
              <button
                type="button"
                onClick={() => void openOrInitChat(false)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-md shadow-[#FF6B00]/20 whitespace-nowrap"
              >
                {currentUser ? (
                  <>
                    <Sparkles size={16} />
                    <span>Chat with Support</span>
                  </>
                ) : (
                  <>
                    <LogIn size={16} />
                    <span>Sign In to Chat</span>
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void openOrInitChat(true)}
                  disabled={initializing || sending}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw size={13} />
                  <span>New Chat</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Chat Workspace */}
        {chatExpanded && (
          <div className="border-t border-white/10 bg-[#12151B]">
            {/* Warning Banner (after 1st improper/off-topic warning) */}
            {status === 'OPEN' && warningCount > 0 && (
              <div className="px-5 py-3 bg-amber-500/15 border-b border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  <strong>Final warning in this session:</strong> Please stay on relevant Talky Bean support topics and maintain respectful language. Repeating improper or off-topic requests will immediately close this chat and record an improper usage notice.
                </p>
              </div>
            )}

            {/* Closed Session Banner */}
            {status === 'CLOSED_IMPROPER_USE' && (
              <div className="px-5 py-3.5 bg-red-500/15 border-b border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-200">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <p className="leading-snug">
                    <strong>Chat closed due to improper usage.</strong> This incident has been recorded. For legitimate support needs, start a new relevant chat or register a complaint below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void openOrInitChat(true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold whitespace-nowrap cursor-pointer shrink-0"
                >
                  Start Fresh Chat
                </button>
              </div>
            )}

            {/* Messages Viewport */}
            <div className="h-[340px] sm:h-[380px] overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
              {initializing ? (
                <div className="h-full flex flex-col items-center justify-center gap-2.5 text-slate-400 text-xs">
                  <Loader2 size={22} className="animate-spin text-[#FF6B00]" />
                  <span>Connecting securely to your account support assistant...</span>
                </div>
              ) : (
                <>
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          'flex flex-col gap-1',
                          isUser ? 'items-end' : 'items-start'
                        )}
                      >
                        <div
                          className={cn(
                            'max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words',
                            isUser
                              ? 'bg-[#FF6B00] text-white rounded-br-md'
                              : msg.flagged
                              ? 'bg-amber-500/15 border border-amber-500/35 text-amber-100 rounded-bl-md'
                              : 'bg-[#1A1F29] border border-white/10 text-slate-100 rounded-bl-md'
                          )}
                        >
                          {msg.content}
                        </div>

                        {/* Inline Escalation Buttons when Assistant recommends human support */}
                        {!isUser && msg.escalateToTicket && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onOpenSupportModal('create')}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#FF6B00]/15 hover:bg-[#FF6B00]/25 border border-[#FF6B00]/40 text-[#FF8533] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Register new complaint
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenSupportModal('list')}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              View your tickets
                            </button>
                          </div>
                        )}

                        <span className="text-[10px] text-slate-500 px-1 tabular-nums">
                          {isUser ? 'You' : 'Support Assistant'} · {formatTime(msg.timestamp)}
                        </span>
                      </div>
                    );
                  })}

                  {sending && (
                    <div className="flex items-start">
                      <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-[#1A1F29] border border-white/10 text-xs text-slate-300 flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-[#FF6B00]" />
                        <span>Checking your account &amp; verifying response...</span>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Quick Suggested Prompts (only when conversation just started and open) */}
            {!initializing && !isClosed && messages.length <= 2 && (
              <div className="px-4 sm:px-5 pb-3 flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendMessage(prompt)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-[#FF6B00]/15 border border-white/10 hover:border-[#FF6B00]/40 text-xs text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <div className="mx-4 sm:mx-5 mb-3 px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle size={14} className="text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Message Composer */}
            <div className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0B0D10]">
              <div className="flex items-end gap-2.5">
                <textarea
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={initializing || sending || isClosed}
                  maxLength={1500}
                  aria-label="Type your support message"
                  placeholder={isClosed ? 'This chat session is closed.' : ''}
                  className="flex-1 min-h-[44px] max-h-28 px-4 py-2.5 rounded-xl bg-[#161B22] border border-white/15 focus:border-[#FF6B00] text-sm text-white placeholder:text-slate-500 outline-none resize-none disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  disabled={initializing || sending || isClosed || !inputText.trim()}
                  aria-label="Send message"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                </button>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                <Lock size={11} className="text-slate-500 shrink-0" />
                <span>Chats will be stored for security purposes.</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. ADJACENT MENU ITEMS IN EXACT ORDER: Register new complaint -> View your tickets */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-text-muted">
          Human Support &amp; Complaint Tickets
        </p>

        <div className="bg-card-bg border border-app-border rounded-2xl overflow-hidden divide-y divide-app-border/60">
          {/* Option 1: Register new complaint */}
          <button
            type="button"
            onClick={() => onOpenSupportModal('create')}
            className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-4 hover:bg-card-soft/60 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/12 border border-[#FF6B00]/25 text-[#FF6B00] flex items-center justify-center shrink-0">
                <FilePlus2 size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-main">
                  Register new complaint
                </p>
                <p className="text-xs text-text-muted mt-0.5">
                  Submit a formal billing, account, or technical issue for human review
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-text-muted shrink-0" />
          </button>

          {/* Option 2: View your tickets */}
          <button
            type="button"
            onClick={() => onOpenSupportModal('list')}
            className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-4 hover:bg-card-soft/60 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-card-soft border border-app-border text-text-main flex items-center justify-center shrink-0">
                <Ticket size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-main">
                  View your tickets
                </p>
                <p className="text-xs text-text-muted mt-0.5">
                  Track status updates, support replies, and past complaint tokens
                </p>
              </div>
            </div>
            <ChevronRight size={18} className="text-text-muted shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
