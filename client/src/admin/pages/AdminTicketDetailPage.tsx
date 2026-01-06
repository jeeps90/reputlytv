import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, MessageSquare, User, Building2, Clock, Send, Lock, CheckCircle2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { format } from "date-fns";

interface TicketMessage {
  id: number;
  content: string;
  senderType: "user" | "admin";
  senderId: number;
  isInternal: boolean;
  createdAt: string;
}

interface TicketDetail {
  id: number;
  subject: string;
  summary: string;
  status: string;
  priority: string;
  category: string;
  userId: number | null;
  organizationId: number | null;
  assignedTo: number | null;
  internalNotes: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  messages: TicketMessage[];
  user?: {
    id: number;
    email: string;
    name: string | null;
  };
  organization?: {
    id: number;
    name: string;
  };
}

const replySchema = z.object({
  content: z.string().min(1, "Reply content is required"),
  isInternal: z.boolean().default(false),
});

type ReplyFormValues = z.infer<typeof replySchema>;

export default function AdminTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = params.id;
  const { toast } = useToast();
  const [status, setStatus] = useState<string>("");
  const [priority, setPriority] = useState<string>("");

  const { data: ticket, isLoading } = useQuery<TicketDetail>({
    queryKey: ["/api/admin/tickets", ticketId],
    enabled: !!ticketId,
  });

  const form = useForm<ReplyFormValues>({
    resolver: zodResolver(replySchema),
    defaultValues: {
      content: "",
      isInternal: false,
    },
  });

  const replyMutation = useMutation({
    mutationFn: async (data: ReplyFormValues) => {
      await apiRequest("POST", `/api/admin/tickets/${ticketId}/reply`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets", ticketId] });
      form.reset();
      toast({ title: "Reply sent" });
    },
    onError: () => {
      toast({ title: "Failed to send reply", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { status?: string; priority?: string }) => {
      await apiRequest("PATCH", `/api/admin/tickets/${ticketId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets", ticketId] });
      toast({ title: "Ticket updated" });
    },
    onError: () => {
      toast({ title: "Failed to update ticket", variant: "destructive" });
    },
  });

  const onSubmitReply = (data: ReplyFormValues) => {
    replyMutation.mutate(data);
  };

  const handleStatusChange = (newStatus: string) => {
    setStatus(newStatus);
    updateMutation.mutate({ status: newStatus });
  };

  const handlePriorityChange = (newPriority: string) => {
    setPriority(newPriority);
    updateMutation.mutate({ priority: newPriority });
  };

  const getStatusBadge = (ticketStatus: string) => {
    switch (ticketStatus) {
      case "open":
        return <Badge variant="default" className="gap-1"><AlertCircle className="w-3 h-3" />Open</Badge>;
      case "in_progress":
        return <Badge variant="outline" className="gap-1 border-blue-500 text-blue-500"><Clock className="w-3 h-3" />In Progress</Badge>;
      case "resolved":
        return <Badge variant="secondary" className="gap-1"><CheckCircle2 className="w-3 h-3" />Resolved</Badge>;
      case "closed":
        return <Badge variant="secondary">Closed</Badge>;
      default:
        return <Badge variant="secondary">{ticketStatus}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32 md:col-span-2" />
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-2">Ticket not found</h2>
          <p className="text-muted-foreground mb-4">The ticket you're looking for doesn't exist.</p>
          <Link href="/admin/tickets">
            <Button>Back to Tickets</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/admin/tickets">
          <Button variant="ghost" size="icon" data-testid="button-back-tickets">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{ticket.subject}</h1>
            {getStatusBadge(ticket.status)}
          </div>
          <p className="text-sm text-muted-foreground">
            Created {format(new Date(ticket.createdAt), "PPP")}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ticket Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground">Status</label>
                <Select value={status || ticket.status} onValueChange={handleStatusChange}>
                  <SelectTrigger data-testid="select-update-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Priority</label>
                <Select value={priority || ticket.priority} onValueChange={handlePriorityChange}>
                  <SelectTrigger data-testid="select-update-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent">Urgent</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Category</label>
                <Badge variant="outline" className="mt-1 capitalize">{ticket.category}</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <User className="w-4 h-4" />
                Customer
              </CardTitle>
            </CardHeader>
            <CardContent>
              {ticket.user ? (
                <div className="space-y-2">
                  <div className="font-medium">{ticket.user.name || "No name"}</div>
                  <div className="text-sm text-muted-foreground">{ticket.user.email}</div>
                  <Link href={`/admin/users/${ticket.user.id}`}>
                    <Button variant="outline" size="sm" className="mt-2">View Profile</Button>
                  </Link>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">No user assigned</p>
              )}
            </CardContent>
          </Card>

          {ticket.organization && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Building2 className="w-4 h-4" />
                  Organization
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="font-medium">{ticket.organization.name}</div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5" />
                Conversation
              </CardTitle>
              <CardDescription>
                {ticket.messages?.length || 0} message{ticket.messages?.length !== 1 ? "s" : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4 mb-6">
                <div className="p-4 bg-muted rounded-lg">
                  <div className="text-sm text-muted-foreground mb-1">Original Request</div>
                  <p className="whitespace-pre-wrap">{ticket.summary}</p>
                </div>

                {ticket.messages?.map((message) => (
                  <div
                    key={message.id}
                    className={`p-4 rounded-lg ${
                      message.senderType === "admin"
                        ? message.isInternal
                          ? "bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800"
                          : "bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800"
                        : "bg-muted"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant={message.senderType === "admin" ? "default" : "secondary"} className="text-xs">
                        {message.senderType === "admin" ? "Staff" : "Customer"}
                      </Badge>
                      {message.isInternal && (
                        <Badge variant="outline" className="text-xs gap-1">
                          <Lock className="w-3 h-3" />
                          Internal Note
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground ml-auto">
                        {format(new Date(message.createdAt), "PPp")}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                  </div>
                ))}

                {(!ticket.messages || ticket.messages.length === 0) && (
                  <p className="text-center text-muted-foreground py-4">
                    No replies yet
                  </p>
                )}
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmitReply)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="content"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            placeholder="Type your reply..."
                            className="min-h-24"
                            data-testid="textarea-reply"
                            {...field}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                  <div className="flex items-center justify-between gap-4">
                    <FormField
                      control={form.control}
                      name="isInternal"
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              data-testid="checkbox-internal"
                            />
                          </FormControl>
                          <FormLabel className="text-sm font-normal cursor-pointer">
                            Internal note (not visible to customer)
                          </FormLabel>
                        </FormItem>
                      )}
                    />
                    <Button
                      type="submit"
                      disabled={replyMutation.isPending}
                      data-testid="button-send-reply"
                    >
                      <Send className="w-4 h-4 mr-2" />
                      {replyMutation.isPending ? "Sending..." : "Send Reply"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
