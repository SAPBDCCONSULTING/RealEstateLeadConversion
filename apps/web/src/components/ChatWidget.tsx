'use client';

import React, { useState, useEffect, useRef } from 'react';

export interface ChatMessage {
  id: string;
  sender: 'BUYER' | 'AI_AGENT' | 'SYSTEM' | 'SALESPERSON';
  text: string;
  timestamp: string;
}

interface ChatWidgetProps {
  apiBaseUrl?: string;
  projectName?: string;
  developerName?: string;
  projectId?: string;
  tenantId?: string;
}

export default function ChatWidget({
  apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1',
  projectName = 'the selected property',
  developerName = 'the developer',
  projectId,
  tenantId,
}: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [hasUnread, setHasUnread] = useState(false);

  // Visitor lead capture state
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [language, setLanguage] = useState('en');

  // Initialize session and greeting
  useEffect(() => {
    let storedSession = '';
    const sessionKey = `lca_chat_session_${projectId || 'uae'}`;
    if (typeof window !== 'undefined') {
      storedSession = sessionStorage.getItem(sessionKey) || '';
      if (!storedSession) {
        storedSession = `web_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        sessionStorage.setItem(sessionKey, storedSession);
      }
      setSessionId(storedSession);
    }

    // Default welcome message
    setMessages([
      {
        id: `msg_welcome_${projectId || 'uae'}`,
        sender: 'AI_AGENT',
        text: `Hello! Welcome to ${projectName} by ${developerName}. I am your AI property advisor. How can I assist you today? You can ask about configurations, pricing, payment plans, or book a site visit.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [projectName, developerName, projectId, tenantId]);

  useEffect(() => {
    if (!sessionId || !isOpen || isLoading) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/chat/history/${encodeURIComponent(sessionId)}`);
        if (!res.ok) return;
        const history = await res.json();
        if (!history.length) return;
        setMessages(history.map((m: any) => ({ id: m.id, sender: m.sender, text: m.content, timestamp: new Date(m.createdAt).toLocaleTimeString('en-AE', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' }) })));
      } catch { /* Retry on the next poll. */ }
    }, 3000);
    return () => clearInterval(timer);
  }, [sessionId, apiBaseUrl, isOpen, isLoading]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || inputText;
    if (!textToSend.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'BUYER',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!customText) setInputText('');
    setIsLoading(true);

    try {
      const res = await fetch(`${apiBaseUrl}/chat/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          message: textToSend.trim(),
          name: visitorName || undefined,
          phone: visitorPhone || undefined,
          projectId,
          tenantId,
          language,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      const aiReplyMessage: ChatMessage = {
        id: data.messageId || `ai_${Date.now()}`,
        sender: 'AI_AGENT',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      if (data.reply) setMessages((prev) => [...prev, aiReplyMessage]);
      if (!isOpen) setHasUnread(true);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'SYSTEM',
          text: 'We could not send your message. Please try again shortly.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorPhone) return;

    try {
      const res = await fetch(`${apiBaseUrl}/chat/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          name: visitorName,
          phone: visitorPhone,
        }),
      });
      if (!res.ok) throw Error('Could not save contact');
      const contactResult = await res.json();
      if (!contactResult.success) throw Error(contactResult.error || 'Send a message first');
      setContactSaved(true);
      setShowContactForm(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `contact_ack_${Date.now()}`,
          sender: 'SYSTEM',
          text: `✅ Thank you ${visitorName || ''}! Your contact details (${visitorPhone}) have been registered. Our property consultant will also be available for personal assistance.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages(prev => [...prev, { id: `contact_error_${Date.now()}`, sender: 'SYSTEM', text: 'Could not save your details. Send a message first, then try again.', timestamp: new Date().toLocaleTimeString() }]);
    }
  };

  const quickPrompts = ['What is the starting price?', 'What is the payment plan?', 'When is handover?', 'Can I book a site visit?'];

  return (
    <div dir={language === 'ar' ? 'rtl' : 'ltr'} style={{ position: 'fixed', bottom: '24px', right: '24px', zIndex: 99999, fontFamily: 'inherit' }}>
      {/* 1. Launcher Button */}
      {!isOpen && (
        <button
          onClick={() => {
            setIsOpen(true);
            setHasUnread(false);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backgroundColor: '#1d4ed8',
            color: '#ffffff',
            border: 'none',
            borderRadius: '50px',
            padding: '12px 20px',
            fontSize: '15px',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 8px 24px rgba(29, 78, 216, 0.35)',
            transition: 'all 0.2s ease-in-out',
          }}
        >
          <span style={{ fontSize: '20px' }}>💬</span>
          <span>Chat with Property AI</span>
          {hasUnread && (
            <span
              style={{
                width: '10px',
                height: '10px',
                backgroundColor: '#ef4444',
                borderRadius: '50%',
                display: 'inline-block',
              }}
            />
          )}
        </button>
      )}

      {isOpen && <label style={{position:'absolute',top:'64px',right:'16px',zIndex:2,fontSize:'14px'}}>Language <select aria-label="Chat language" value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English</option><option value="ar">العربية</option><option value="hi">हिन्दी</option></select></label>}
      {/* 2. Floating Chat Drawer */}
      {isOpen && (
        <div
          style={{
            width: '380px',
            maxWidth: 'calc(100vw - 32px)',
            height: '600px',
            maxHeight: 'calc(100vh - 48px)',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
          }}
        >
          {/* Header */}
          <div
            style={{
              backgroundColor: '#1e3a8a',
              color: '#ffffff',
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '15px' }}>{projectName}</div>
              <div style={{ fontSize: '12px', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '8px', height: '8px', backgroundColor: '#22c55e', borderRadius: '50%' }} />
                AI Property Advisor • 24/7
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ffffff',
                fontSize: '20px',
                cursor: 'pointer',
                padding: '4px',
                opacity: 0.8,
              }}
            >
              ✕
            </button>
          </div>

          {/* AI Disclosure Bar (FR-2.6) */}
          <div
            style={{
              backgroundColor: '#f1f5f9',
              padding: '8px 12px',
              fontSize: '11px',
              color: '#475569',
              borderBottom: '1px solid #e2e8f0',
              textAlign: 'center',
            }}
          >
            🤖 AI assistant grounded in Project project knowledge. Say "Human" anytime to request human callback.
          </div>

          {/* Contact capture toggle button */}
          {!contactSaved && (
            <div
              style={{
                backgroundColor: '#eff6ff',
                padding: '6px 12px',
                fontSize: '12px',
                color: '#1d4ed8',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid #dbeafe',
              }}
            >
              <span>Want a consultant to call you back?</span>
              <button
                onClick={() => setShowContactForm(!showContactForm)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#1d4ed8',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  fontSize: '12px',
                }}
              >
                {showContactForm ? 'Hide' : 'Add Details'}
              </button>
            </div>
          )}

          {/* Inline Contact Form */}
          {showContactForm && !contactSaved && (
            <form
              onSubmit={handleSaveContact}
              style={{
                padding: '10px 14px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <input
                type="text"
                placeholder="Your Full Name"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                }}
              />
              <input
                type="tel"
                placeholder="Your Mobile Number (+971...)"
                required
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                }}
              />
              <button
                type="submit"
                style={{
                  backgroundColor: '#1d4ed8',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Save Contact
              </button>
            </form>
          )}

          {/* Messages Container */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              backgroundColor: '#fcfcfd',
            }}
          >
            {messages.map((m) => {
              const isUser = m.sender === 'BUYER';
              const isSystem = m.sender === 'SYSTEM';

              if (isSystem) {
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: 'center',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      maxWidth: '90%',
                      textAlign: 'center',
                    }}
                  >
                    {m.text}
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '82%',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div
                    style={{
                      backgroundColor: isUser ? '#1d4ed8' : '#ffffff',
                      color: isUser ? '#ffffff' : '#1e293b',
                      padding: '10px 14px',
                      borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                      fontSize: '14px',
                      lineHeight: '1.45',
                      boxShadow: isUser
                        ? '0 2px 6px rgba(29, 78, 216, 0.2)'
                        : '0 2px 6px rgba(0, 0, 0, 0.05)',
                      border: isUser ? 'none' : '1px solid #e2e8f0',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {m.text}
                  </div>
                  <span
                    style={{
                      fontSize: '10px',
                      color: '#94a3b8',
                      marginTop: '3px',
                      alignSelf: isUser ? 'flex-end' : 'flex-start',
                    }}
                  >
                    {m.timestamp}
                  </span>
                </div>
              );
            })}

            {isLoading && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: '#ffffff',
                  padding: '8px 14px',
                  borderRadius: '14px 14px 14px 2px',
                  border: '1px solid #e2e8f0',
                  fontSize: '13px',
                  color: '#64748b',
                  fontStyle: 'italic',
                }}
              >
                AI assistant is typing...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick suggestions */}
          {messages.length <= 3 && !isLoading && (
            <div
              style={{
                display: 'flex',
                gap: '6px',
                padding: '6px 12px',
                overflowX: 'auto',
                whiteSpace: 'nowrap',
                backgroundColor: '#ffffff',
                borderTop: '1px solid #f1f5f9',
              }}
            >
              {quickPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(prompt)}
                  style={{
                    backgroundColor: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    borderRadius: '20px',
                    padding: '5px 10px',
                    fontSize: '11px',
                    color: '#334155',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            style={{
              padding: '10px 12px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              gap: '8px',
            }}
          >
            <input
              type="text"
              placeholder="Type your question..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isLoading}
              style={{
                flex: 1,
                padding: '10px 14px',
                border: '1px solid #cbd5e1',
                borderRadius: '24px',
                fontSize: '14px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              style={{
                backgroundColor: inputText.trim() && !isLoading ? '#1d4ed8' : '#cbd5e1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '50%',
                width: '40px',
                height: '40px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: inputText.trim() && !isLoading ? 'pointer' : 'default',
                fontSize: '16px',
              }}
            >
              ➤
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
