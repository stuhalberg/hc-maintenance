import { useState, useRef, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Bot,
  Send,
  User,
  Sparkles,
  Lightbulb,
  Trash2,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

const SUGGESTED_PROMPTS = [
  "Show me all open maintenance items for cabins in the city",
  "Which cabins have overdue recurring tasks?",
  "List all Emergency priority items",
  "What tasks are assigned to Josh?",
  "How many maintenance items were completed this month?",
  "Show me cabins that are available today",
];

function formatMessageContent(content: string) {
  const lines = content.split("\n");
  const result: JSX.Element[] = [];
  let inTable = false;
  let tableRows: string[][] = [];
  let tableKey = 0;

  function flushTable() {
    if (tableRows.length === 0) return;
    const headers = tableRows[0];
    const dataRows = tableRows.slice(1);
    result.push(
      <div key={`table-${tableKey++}`} className="overflow-x-auto my-2">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-muted/50">
              {headers.map((h, i) => (
                <th key={i} className="text-left px-2 py-1.5 font-medium border-b whitespace-nowrap">
                  {h.trim()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dataRows.map((row, ri) => (
              <tr key={ri} className={ri % 2 === 0 ? "" : "bg-muted/20"}>
                {row.map((cell, ci) => (
                  <td key={ci} className="px-2 py-1.5 border-b border-muted/30 whitespace-nowrap">
                    {cell.trim()}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      if (trimmed.replace(/[|\-\s]/g, "").length === 0) {
        continue;
      }
      const cells = trimmed.split("|").filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
      if (!inTable) {
        inTable = true;
      }
      tableRows.push(cells);
      continue;
    }

    if (inTable) {
      inTable = false;
      flushTable();
    }

    if (trimmed === "") {
      result.push(<div key={`space-${i}`} className="h-2" />);
    } else if (trimmed.startsWith("### ")) {
      result.push(
        <p key={`h3-${i}`} className="font-semibold text-foreground text-xs mt-2">
          {trimmed.slice(4)}
        </p>
      );
    } else if (trimmed.startsWith("## ")) {
      result.push(
        <p key={`h2-${i}`} className="font-semibold text-foreground text-sm mt-2">
          {trimmed.slice(3)}
        </p>
      );
    } else if (trimmed.startsWith("**") && trimmed.endsWith("**")) {
      result.push(
        <p key={`bold-${i}`} className="font-semibold text-foreground text-xs mt-1">
          {trimmed.replace(/\*\*/g, "")}
        </p>
      );
    } else if (/^\d+\.\s/.test(trimmed)) {
      result.push(
        <div key={`ol-${i}`} className="flex gap-1.5 text-xs ml-2">
          <span className="text-muted-foreground font-medium">{trimmed.match(/^\d+\./)![0]}</span>
          <span>{renderInlineBold(trimmed.replace(/^\d+\.\s*/, ""))}</span>
        </div>
      );
    } else if (trimmed.startsWith("- ")) {
      result.push(
        <div key={`li-${i}`} className="flex gap-1.5 text-xs ml-2">
          <span className="text-muted-foreground">•</span>
          <span>{renderInlineBold(trimmed.slice(2))}</span>
        </div>
      );
    } else {
      result.push(
        <p key={`p-${i}`} className="text-xs">
          {renderInlineBold(trimmed)}
        </p>
      );
    }
  }

  if (inTable) {
    flushTable();
  }

  return result;
}

function renderInlineBold(text: string): (string | JSX.Element)[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <span key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </span>
      );
    }
    return part;
  });
}

function loadStoredMessages(storageKey: string): ChatMessage[] {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }));
    }
  } catch {}
  return [];
}

export default function AIAssistantPage() {
  const { data: authData } = useQuery<{ id: number; email: string }>({ queryKey: ["/api/auth/me"] });
  const storageKey = authData?.email
    ? `heavenchat-messages-${authData.email}`
    : "heavenchat-messages";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const loadedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (authData?.email && loadedKeyRef.current !== storageKey) {
      loadedKeyRef.current = storageKey;
      setMessages(loadStoredMessages(storageKey));
    }
  }, [authData?.email, storageKey]);

  useEffect(() => {
    if (loadedKeyRef.current && messages.length > 0) {
      localStorage.setItem(storageKey, JSON.stringify(messages));
    }
  }, [messages, storageKey]);

  const clearChat = () => {
    setMessages([]);
    localStorage.removeItem(storageKey);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText || isTyping) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: messageText,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsTyping(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const assistantId = `assistant-${Date.now()}`;

    try {
      const history = messages.map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ message: messageText, history }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `Error ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");

      const decoder = new TextDecoder();
      let accumulated = "";
      let hasCreatedMessage = false;
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const event of events) {
          const lines = event.split("\n");
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;

            try {
              const parsed = JSON.parse(jsonStr);
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (parsed.done) continue;
              if (parsed.content) {
                accumulated += parsed.content;
                if (!hasCreatedMessage) {
                  hasCreatedMessage = true;
                  setIsTyping(false);
                  setMessages((prev) => [...prev, {
                    id: assistantId,
                    role: "assistant",
                    content: accumulated,
                    timestamp: new Date(),
                  }]);
                } else {
                  setMessages((prev) => prev.map((m) =>
                    m.id === assistantId ? { ...m, content: accumulated } : m
                  ));
                }
              }
            } catch (parseErr: any) {
              if (parseErr.message && parseErr.message !== "Unexpected end of JSON input") {
                throw parseErr;
              }
            }
          }
        }
      }

      if (!hasCreatedMessage) {
        setMessages((prev) => [...prev, {
          id: assistantId,
          role: "assistant",
          content: "I wasn't able to generate a response. Please try again.",
          timestamp: new Date(),
        }]);
      }
    } catch (err: any) {
      const errorContent = err?.message?.includes("API key")
        ? "OpenAI API key is not configured or is invalid. Please check your API key in Secrets."
        : "Sorry, I encountered an error processing your request. Please try again.";

      setMessages((prev) => {
        const existing = prev.find((m) => m.id === assistantId);
        if (existing) {
          return prev.map((m) => m.id === assistantId ? { ...m, content: errorContent } : m);
        }
        return [...prev, {
          id: assistantId,
          role: "assistant",
          content: errorContent,
          timestamp: new Date(),
        }];
      });
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-49px)]">
      <div className="px-4 md:px-6 pt-4 pb-2 flex-shrink-0">
        <div className="flex items-center justify-between mb-1">
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-ai-title">HeavenChat</h1>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearChat}
              className="text-muted-foreground hover:text-destructive"
              data-testid="button-clear-chat"
            >
              <Trash2 className="w-4 h-4 mr-1.5" />
              Clear Chat
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Ask questions about your maintenance data in plain English. Powered by AI with live data from your database.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 md:px-6 space-y-4" data-testid="chat-messages">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <Sparkles className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-lg font-semibold mb-2">Ask me anything about your maintenance data</h2>
            <p className="text-xs text-muted-foreground mb-6">
              I can help you find maintenance items, check cabin availability, track recurring tasks, and analyze your operations. Try one of the suggestions below to get started.
            </p>
            <div className="flex flex-col gap-2 w-full">
              <div className="flex items-center gap-1.5 mb-1">
                <Lightbulb className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground">Suggested prompts</span>
              </div>
              {SUGGESTED_PROMPTS.map((prompt, i) => (
                <Button
                  key={i}
                  variant="outline"
                  onClick={() => handleSend(prompt)}
                  className="text-left text-xs px-3 py-2.5 h-auto justify-start font-normal"
                  data-testid={`button-suggested-prompt-${i}`}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            data-testid={`chat-message-${msg.role}-${msg.id}`}
          >
            {msg.role === "assistant" && (
              <div className="w-7 h-7 rounded-full bg-[#9a7352]/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Bot className="w-4 h-4 text-[#9a7352]" />
              </div>
            )}
            <div
              className={`max-w-[85%] md:max-w-[75%] rounded-lg px-3 py-2.5 ${
                msg.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-[#9a7352]/10 border border-[#9a7352]/25 text-foreground"
              }`}
            >
              {msg.role === "user" ? (
                <p className="text-xs">{msg.content}</p>
              ) : (
                <div className="space-y-0.5">{formatMessageContent(msg.content)}</div>
              )}
              <p className={`text-[10px] mt-1.5 ${msg.role === "user" ? "text-primary-foreground/60" : "text-muted-foreground"}`}>
                {msg.timestamp.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
            {msg.role === "user" && (
              <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                <User className="w-4 h-4 text-primary-foreground" />
              </div>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="flex gap-3 justify-start" data-testid="chat-typing-indicator">
            <div className="w-7 h-7 rounded-full bg-[#9a7352]/15 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Bot className="w-4 h-4 text-[#9a7352]" />
            </div>
            <div className="bg-[#9a7352]/10 border border-[#9a7352]/25 rounded-lg px-4 py-3">
              <div className="flex gap-1">
                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {messages.length > 0 && (
        <div className="px-4 md:px-6 py-1.5 flex-shrink-0">
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {SUGGESTED_PROMPTS.slice(0, 4).map((prompt, i) => (
              <Button
                key={i}
                variant="outline"
                size="sm"
                onClick={() => handleSend(prompt)}
                className="text-[10px] rounded-full whitespace-nowrap flex-shrink-0 font-normal"
                data-testid={`button-quick-prompt-${i}`}
              >
                {prompt}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="px-4 md:px-6 pb-4 pt-2 flex-shrink-0 border-t bg-background">
        <div className="flex gap-2 items-end max-w-4xl">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your maintenance data..."
            className="resize-none min-h-[40px] max-h-[120px] text-xs"
            rows={1}
            data-testid="input-chat-message"
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = Math.min(target.scrollHeight, 120) + "px";
            }}
          />
          <Button
            onClick={() => handleSend()}
            disabled={!input.trim() || isTyping}
            size="icon"
            className="flex-shrink-0"
            data-testid="button-send-message"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
