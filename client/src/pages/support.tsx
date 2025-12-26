import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MessageSquare, Send, TicketPlus, ThumbsUp, ThumbsDown, Clock, CheckCircle2, AlertCircle, Loader2, User, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SupportTicket, SupportMessage } from "@shared/schema";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

interface TicketWithMessages extends SupportTicket {
  messages: SupportMessage[];
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "outline"; icon: typeof Clock }> = {
  open: { label: "Open", variant: "secondary", icon: Clock },
  in_progress: { label: "In Progress", variant: "default", icon: AlertCircle },
  resolved: { label: "Resolved", variant: "outline", icon: CheckCircle2 },
  closed: { label: "Closed", variant: "outline", icon: CheckCircle2 },
};

function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || statusConfig.open;
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

export default function SupportPage() {
  const { toast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showTicketCreate, setShowTicketCreate] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<TicketWithMessages | null>(null);
  const [ticketSheetOpen, setTicketSheetOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: tickets, isLoading: ticketsLoading } = useQuery<SupportTicket[]>({
    queryKey: ["/api/support/tickets"],
  });

  const createTicketMutation = useMutation({
    mutationFn: async (data: { subject: string; summary?: string; conversationId?: number }) => {
      const response = await apiRequest("POST", "/api/support/tickets", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/support/tickets"] });
      toast({ title: "Ticket created", description: "Your support ticket has been submitted." });
      setShowTicketCreate(false);
      setShowFeedback(false);
      setMessages([]);
      setConversationId(null);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create ticket.", variant: "destructive" });
    },
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: inputValue.trim(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue("");
    setIsStreaming(true);
    setShowFeedback(false);

    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      isStreaming: true,
    };
    setMessages(prev => [...prev, assistantMessage]);

    try {
      const response = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          content: userMessage.content,
          conversationId,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to send message");
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.conversationId && !conversationId) {
                setConversationId(data.conversationId);
              }
              
              if (data.content) {
                fullContent += data.content;
                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === assistantMessage.id
                      ? { ...msg, content: fullContent }
                      : msg
                  )
                );
              }
              
              if (data.done) {
                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === assistantMessage.id
                      ? { ...msg, isStreaming: false }
                      : msg
                  )
                );
                if (data.showTicketPrompt) {
                  setShowFeedback(true);
                }
              }
            } catch (e) {
              // Ignore parse errors for incomplete chunks
            }
          }
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === assistantMessage.id
            ? { ...msg, content: "Sorry, I encountered an error. Please try again.", isStreaming: false }
            : msg
        )
      );
      toast({ title: "Error", description: "Failed to send message.", variant: "destructive" });
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleFeedback = (resolved: boolean) => {
    if (resolved) {
      toast({ title: "Great!", description: "We're glad we could help!" });
      setShowFeedback(false);
      setMessages([]);
      setConversationId(null);
    } else {
      setShowTicketCreate(true);
      setShowFeedback(false);
    }
  };

  const handleCreateTicket = () => {
    const subject = messages.find(m => m.role === "user")?.content.slice(0, 100) || "Support Request";
    const summary = messages.map(m => `${m.role === "user" ? "User" : "AI"}: ${m.content}`).join("\n\n");
    createTicketMutation.mutate({
      subject,
      summary,
      conversationId: conversationId || undefined,
    });
  };

  const loadTicketDetails = async (ticketId: number) => {
    try {
      const response = await fetch(`/api/support/tickets/${ticketId}`, {
        credentials: "include",
      });
      if (response.ok) {
        const ticket = await response.json();
        setSelectedTicket(ticket);
        setTicketSheetOpen(true);
      }
    } catch (error) {
      toast({ title: "Error", description: "Failed to load ticket details.", variant: "destructive" });
    }
  };

  return (
    <div className="p-6 h-[calc(100vh-4rem)]">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold" data-testid="text-page-title">Support</h1>
        <p className="text-muted-foreground">Get help with your screens or view your support tickets</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100%-5rem)]">
        {/* Left Panel: AI Chat */}
        <Card className="flex flex-col h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary" />
              Live Support
            </CardTitle>
            <CardDescription>Describe your issue and we'll help you troubleshoot it</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col overflow-hidden">
            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-4 pb-4">
                {messages.length === 0 && (
                  <div className="text-center py-12 text-muted-foreground">
                    <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="text-sm">How can we help you today?</p>
                    <p className="text-xs mt-2">Describe your issue — we'll guide you through it step by step.</p>
                  </div>
                )}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    data-testid={`chat-message-${msg.role}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <MessageSquare className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-lg px-4 py-2 ${
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted"
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      {msg.isStreaming && (
                        <Loader2 className="h-4 w-4 animate-spin mt-2" />
                      )}
                    </div>
                    {msg.role === "user" && (
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {showFeedback && (
              <div className="border-t pt-4 mb-4">
                <p className="text-sm text-center mb-3">Did this resolve your issue?</p>
                <div className="flex justify-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleFeedback(true)}
                    className="gap-2"
                    data-testid="button-feedback-yes"
                  >
                    <ThumbsUp className="h-4 w-4" />
                    Yes, thanks!
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleFeedback(false)}
                    className="gap-2"
                    data-testid="button-feedback-no"
                  >
                    <ThumbsDown className="h-4 w-4" />
                    No, I need more help
                  </Button>
                </div>
              </div>
            )}

            {showTicketCreate && (
              <div className="border-t pt-4 mb-4">
                <p className="text-sm text-center mb-3">Would you like to create a support ticket?</p>
                <div className="flex justify-center gap-3">
                  <Button
                    size="sm"
                    onClick={handleCreateTicket}
                    disabled={createTicketMutation.isPending}
                    className="gap-2"
                    data-testid="button-create-ticket"
                  >
                    {createTicketMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <TicketPlus className="h-4 w-4" />
                    )}
                    Create Support Ticket
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowTicketCreate(false)}
                    data-testid="button-cancel-ticket"
                  >
                    Continue chatting
                  </Button>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t">
              <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Type your message..."
                disabled={isStreaming}
                data-testid="input-chat-message"
              />
              <Button
                onClick={sendMessage}
                disabled={!inputValue.trim() || isStreaming}
                size="icon"
                data-testid="button-send-message"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right Panel: Ticket History */}
        <Card className="flex flex-col h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-muted-foreground" />
              Your Tickets
            </CardTitle>
            <CardDescription>View and manage your support tickets</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 overflow-hidden">
            <ScrollArea className="h-full">
              {ticketsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-4 border rounded-lg">
                      <Skeleton className="h-5 w-3/4 mb-2" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  ))}
                </div>
              ) : tickets && tickets.length > 0 ? (
                <div className="space-y-3 pr-4">
                  {tickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      onClick={() => loadTicketDetails(ticket.id)}
                      className="w-full text-left p-4 border rounded-lg hover-elevate transition-all"
                      data-testid={`ticket-item-${ticket.id}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{ticket.subject}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {ticket.ticketNumber} &middot;{" "}
                            {new Date(ticket.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={ticket.status} />
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-sm">No support tickets yet</p>
                  <p className="text-xs mt-2">Chat with our AI assistant to get help</p>
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Ticket Detail Sheet */}
      <Sheet open={ticketSheetOpen} onOpenChange={setTicketSheetOpen}>
        <SheetContent className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              {selectedTicket?.ticketNumber}
            </SheetTitle>
            <SheetDescription>{selectedTicket?.subject}</SheetDescription>
          </SheetHeader>
          {selectedTicket && (
            <div className="mt-6 space-y-4">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedTicket.status} />
                <span className="text-sm text-muted-foreground">
                  Created {new Date(selectedTicket.createdAt).toLocaleDateString()}
                </span>
              </div>
              
              <ScrollArea className="h-[calc(100vh-250px)]">
                <div className="space-y-4 pr-4">
                  {selectedTicket.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg ${
                        msg.senderType === "user" ? "bg-primary/10 ml-8" : "bg-muted mr-8"
                      }`}
                      data-testid={`ticket-message-${msg.id}`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium capitalize">
                          {msg.senderType === "ai" ? "Support" : msg.senderType}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(msg.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
