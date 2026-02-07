import { Router, type Request, type Response } from "express";
import { storage } from "./storage";
import { requireStaff, requirePermission, logAdminAction } from "./adminMiddleware";
import bcrypt from "bcryptjs";
import type { StaffRole, InsertSupportTicket, InsertSupportMessage } from "@shared/schema";

const router = Router();

router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    
    const user = await storage.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    
    if (user.authScope !== "staff") {
      return res.status(403).json({ message: "Staff access required" });
    }
    
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    
    req.session.userId = user.id;
    req.session.userEmail = user.email;
    req.session.userRole = user.role;
    req.session.organizationId = user.organizationId;
    req.session.authScope = user.authScope;
    req.session.staffRole = user.staffRole as StaffRole;
    
    await storage.updateUserLastLogin(user.id);
    
    await logAdminAction(req, "admin.login", {
      targetType: "user",
      targetId: String(user.id),
      targetName: user.email,
    });
    
    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      authScope: user.authScope,
      staffRole: user.staffRole,
    };
    
    return res.json({ message: "Login successful", user: safeUser });
  } catch (error) {
    console.error("Admin login error:", error);
    return res.status(500).json({ message: "Login failed" });
  }
});

router.post("/logout", requireStaff, async (req: Request, res: Response) => {
  try {
    await logAdminAction(req, "admin.logout", {
      targetType: "user",
      targetId: String(req.session.userId),
      targetName: req.session.userEmail,
    });
    
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Logout failed" });
      }
      res.clearCookie("connect.sid");
      return res.json({ message: "Logged out successfully" });
    });
  } catch (error) {
    console.error("Admin logout error:", error);
    return res.status(500).json({ message: "Logout failed" });
  }
});

router.get("/me", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = await storage.getUserById(req.session.userId!);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    return res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      authScope: user.authScope,
      staffRole: user.staffRole,
    });
  } catch (error) {
    console.error("Admin me error:", error);
    return res.status(500).json({ message: "Failed to get user info" });
  }
});

router.get("/dashboard", requirePermission("dashboard.read"), async (req: Request, res: Response) => {
  try {
    const stats = await storage.getDashboardStats();
    return res.json(stats);
  } catch (error) {
    console.error("Dashboard stats error:", error);
    return res.status(500).json({ message: "Failed to get dashboard stats" });
  }
});

router.get("/users", requirePermission("users.read"), async (req: Request, res: Response) => {
  try {
    const { status, pastDue, trialExpiring, page, limit } = req.query;
    
    const filters: any = {};
    if (status) filters.status = status as string;
    if (pastDue === "true") filters.pastDue = true;
    if (trialExpiring === "true") filters.trialExpiring = true;
    if (page) filters.page = parseInt(page as string, 10);
    if (limit) filters.limit = parseInt(limit as string, 10);
    
    const result = await storage.getUsersForAdmin(filters);
    
    const safeUsers = result.users.map(u => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      organizationId: u.organizationId,
      emailVerified: u.emailVerified,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      organization: u.organization,
      screensCount: u.screensCount,
    }));
    
    return res.json({ users: safeUsers, total: result.total });
  } catch (error) {
    console.error("Get users error:", error);
    return res.status(500).json({ message: "Failed to get users" });
  }
});

router.get("/users/:id", requirePermission("users.read"), async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const user = await storage.getUserById(userId);
    
    if (!user || user.authScope !== "customer") {
      return res.status(404).json({ message: "User not found" });
    }
    
    let organization;
    let screensCount = 0;
    
    if (user.organizationId) {
      organization = await storage.getOrganization(user.organizationId);
      const screens = await storage.getAllScreens(user.organizationId);
      screensCount = screens.length;
    }
    
    await logAdminAction(req, "admin.user_viewed", {
      targetType: "user",
      targetId: String(user.id),
      targetName: user.email,
    });
    
    return res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organizationId: user.organizationId,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      organization,
      screensCount,
    });
  } catch (error) {
    console.error("Get user error:", error);
    return res.status(500).json({ message: "Failed to get user" });
  }
});

router.get("/subscriptions", requirePermission("subscriptions.read"), async (req: Request, res: Response) => {
  try {
    const orgs = await storage.getAllOrganizations();
    
    const subscriptions = orgs.map(org => ({
      organizationId: org.id,
      organizationName: org.name,
      subscriptionStatus: org.subscriptionStatus,
      screenLimit: org.screenLimit,
      stripeCustomerId: org.stripeCustomerId,
      stripeSubscriptionId: org.stripeSubscriptionId,
      createdAt: org.createdAt,
    }));
    
    return res.json({ subscriptions });
  } catch (error) {
    console.error("Get subscriptions error:", error);
    return res.status(500).json({ message: "Failed to get subscriptions" });
  }
});

router.post("/subscriptions/:orgId/pause", requirePermission("subscriptions.write"), async (req: Request, res: Response) => {
  try {
    const orgId = parseInt(req.params.orgId, 10);
    const org = await storage.getOrganization(orgId);
    
    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }
    
    await storage.updateOrganization(orgId, { subscriptionStatus: "paused" });
    
    await logAdminAction(req, "subscription.paused", {
      targetType: "organization",
      targetId: String(orgId),
      targetName: org.name,
      organizationId: orgId,
    });
    
    return res.json({ message: "Subscription paused" });
  } catch (error) {
    console.error("Pause subscription error:", error);
    return res.status(500).json({ message: "Failed to pause subscription" });
  }
});

router.post("/subscriptions/:orgId/resume", requirePermission("subscriptions.write"), async (req: Request, res: Response) => {
  try {
    const orgId = parseInt(req.params.orgId, 10);
    const org = await storage.getOrganization(orgId);
    
    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }
    
    await storage.updateOrganization(orgId, { subscriptionStatus: "active" });
    
    await logAdminAction(req, "subscription.resumed", {
      targetType: "organization",
      targetId: String(orgId),
      targetName: org.name,
      organizationId: orgId,
    });
    
    return res.json({ message: "Subscription resumed" });
  } catch (error) {
    console.error("Resume subscription error:", error);
    return res.status(500).json({ message: "Failed to resume subscription" });
  }
});

router.get("/screens", requirePermission("screens.read"), async (req: Request, res: Response) => {
  try {
    const { organizationId, isOnline, isPaired, page, limit } = req.query;
    
    const filters: any = {};
    if (organizationId) filters.organizationId = parseInt(organizationId as string, 10);
    if (isOnline !== undefined) filters.isOnline = isOnline === "true";
    if (isPaired !== undefined) filters.isPaired = isPaired === "true";
    if (page) filters.page = parseInt(page as string, 10);
    if (limit) filters.limit = parseInt(limit as string, 10);
    
    const result = await storage.getScreensForAdmin(filters);
    return res.json(result);
  } catch (error) {
    console.error("Get screens error:", error);
    return res.status(500).json({ message: "Failed to get screens" });
  }
});

router.get("/screens/:id", requirePermission("screens.read"), async (req: Request, res: Response) => {
  try {
    const screenId = parseInt(req.params.id, 10);
    const screen = await storage.getScreen(screenId);
    
    if (!screen) {
      return res.status(404).json({ message: "Screen not found" });
    }
    
    let organization;
    if (screen.organizationId) {
      organization = await storage.getOrganization(screen.organizationId);
    }
    
    return res.json({ ...screen, organization });
  } catch (error) {
    console.error("Get screen error:", error);
    return res.status(500).json({ message: "Failed to get screen" });
  }
});

router.post("/screens/:id/force-sync", requirePermission("screens.write"), async (req: Request, res: Response) => {
  try {
    const screenId = parseInt(req.params.id, 10);
    const screen = await storage.getScreen(screenId);
    
    if (!screen) {
      return res.status(404).json({ message: "Screen not found" });
    }
    
    await storage.updateScreenDiagnosticsRequested(screenId);
    
    await logAdminAction(req, "screen.force_sync", {
      targetType: "screen",
      targetId: String(screenId),
      targetName: screen.name,
      organizationId: screen.organizationId,
    });
    
    return res.json({ message: "Force sync requested" });
  } catch (error) {
    console.error("Force sync error:", error);
    return res.status(500).json({ message: "Failed to force sync" });
  }
});

router.post("/screens/:id/disable", requirePermission("screens.write"), async (req: Request, res: Response) => {
  try {
    const screenId = parseInt(req.params.id, 10);
    const screen = await storage.getScreen(screenId);
    
    if (!screen) {
      return res.status(404).json({ message: "Screen not found" });
    }
    
    await storage.updateScreen(screenId, { isActive: false });
    
    await logAdminAction(req, "screen.disabled", {
      targetType: "screen",
      targetId: String(screenId),
      targetName: screen.name,
      organizationId: screen.organizationId,
    });
    
    return res.json({ message: "Screen disabled" });
  } catch (error) {
    console.error("Disable screen error:", error);
    return res.status(500).json({ message: "Failed to disable screen" });
  }
});

router.post("/screens/:id/enable", requirePermission("screens.write"), async (req: Request, res: Response) => {
  try {
    const screenId = parseInt(req.params.id, 10);
    const screen = await storage.getScreen(screenId);
    
    if (!screen) {
      return res.status(404).json({ message: "Screen not found" });
    }
    
    await storage.updateScreen(screenId, { isActive: true });
    
    await logAdminAction(req, "screen.enabled", {
      targetType: "screen",
      targetId: String(screenId),
      targetName: screen.name,
      organizationId: screen.organizationId,
    });
    
    return res.json({ message: "Screen enabled" });
  } catch (error) {
    console.error("Enable screen error:", error);
    return res.status(500).json({ message: "Failed to enable screen" });
  }
});

router.post("/screens/:id/canary", requirePermission("screens.write"), async (req: Request, res: Response) => {
  try {
    const screenId = parseInt(req.params.id, 10);
    const screen = await storage.getScreen(screenId);
    
    if (!screen) {
      return res.status(404).json({ message: "Screen not found" });
    }
    
    const { isCanary } = req.body;
    if (typeof isCanary !== "boolean") {
      return res.status(400).json({ message: "isCanary must be a boolean" });
    }
    
    await storage.updateScreen(screenId, { isCanary });
    
    await logAdminAction(req, isCanary ? "screen.canary_enabled" : "screen.canary_disabled", {
      targetType: "screen",
      targetId: String(screenId),
      targetName: screen.name,
      organizationId: screen.organizationId,
    });
    
    return res.json({ message: isCanary ? "Screen marked as canary" : "Screen removed from canary" });
  } catch (error) {
    console.error("Toggle canary error:", error);
    return res.status(500).json({ message: "Failed to toggle canary status" });
  }
});

router.get("/tickets", requirePermission("tickets.read"), async (req: Request, res: Response) => {
  try {
    const { status, priority, category, assignedTo, page, limit } = req.query;
    
    const filters: any = {};
    if (status) filters.status = status as string;
    if (priority) filters.priority = priority as string;
    if (category) filters.category = category as string;
    if (assignedTo) filters.assignedTo = parseInt(assignedTo as string, 10);
    if (page) filters.page = parseInt(page as string, 10);
    if (limit) filters.limit = parseInt(limit as string, 10);
    
    const result = await storage.getTicketsForAdmin(filters);
    
    const ticketsWithInfo = await Promise.all(result.tickets.map(async (ticket) => {
      let user;
      let organization;
      
      if (ticket.userId) {
        const u = await storage.getUserById(ticket.userId);
        if (u) {
          user = { id: u.id, email: u.email, name: u.name };
        }
      }
      
      if (ticket.organizationId) {
        organization = await storage.getOrganization(ticket.organizationId);
      }
      
      return { ...ticket, user, organization };
    }));
    
    return res.json({ tickets: ticketsWithInfo, total: result.total });
  } catch (error) {
    console.error("Get tickets error:", error);
    return res.status(500).json({ message: "Failed to get tickets" });
  }
});

router.post("/tickets", requirePermission("tickets.write"), async (req: Request, res: Response) => {
  try {
    const { subject, description, priority, category, userId, organizationId } = req.body;
    
    if (!subject || !description) {
      return res.status(400).json({ message: "Subject and description are required" });
    }
    
    const ticketData: InsertSupportTicket = {
      subject,
      summary: description,
      priority: priority || "normal",
      category: category || "technical",
      status: "open",
      userId: userId || null,
      organizationId: organizationId || null,
    };
    
    const ticket = await storage.createSupportTicket(ticketData);
    
    await logAdminAction(req, "admin.ticket_created", {
      targetType: "ticket",
      targetId: String(ticket.id),
      targetName: ticket.subject,
      organizationId: ticket.organizationId,
    });
    
    return res.status(201).json(ticket);
  } catch (error) {
    console.error("Create ticket error:", error);
    return res.status(500).json({ message: "Failed to create ticket" });
  }
});

router.get("/tickets/:id", requirePermission("tickets.read"), async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.id, 10);
    const ticket = await storage.getSupportTicket(ticketId);
    
    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }
    
    const messages = await storage.getSupportMessages(ticketId);
    
    let user;
    if (ticket.userId) {
      user = await storage.getUserById(ticket.userId);
    }
    
    let organization;
    if (ticket.organizationId) {
      organization = await storage.getOrganization(ticket.organizationId);
    }
    
    return res.json({
      ...ticket,
      messages,
      user: user ? { id: user.id, email: user.email, name: user.name } : null,
      organization,
    });
  } catch (error) {
    console.error("Get ticket error:", error);
    return res.status(500).json({ message: "Failed to get ticket" });
  }
});

router.patch("/tickets/:id", requirePermission("tickets.write"), async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.id, 10);
    const { status, priority, assignedTo, internalNotes, category } = req.body;
    
    const ticket = await storage.getSupportTicket(ticketId);
    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }
    
    const updates: any = {};
    if (status) updates.status = status;
    if (priority) updates.priority = priority;
    if (assignedTo !== undefined) updates.assignedTo = assignedTo;
    if (internalNotes !== undefined) updates.internalNotes = internalNotes;
    if (category) updates.category = category;
    
    if (status === "resolved") {
      updates.resolvedAt = new Date();
    }
    if (status === "closed") {
      updates.closedAt = new Date();
    }
    
    const updated = await storage.updateSupportTicket(ticketId, updates);
    
    await logAdminAction(req, "admin.ticket_updated", {
      targetType: "ticket",
      targetId: String(ticketId),
      targetName: ticket.subject,
      organizationId: ticket.organizationId,
      metadata: { changes: Object.keys(updates) },
    });
    
    return res.json(updated);
  } catch (error) {
    console.error("Update ticket error:", error);
    return res.status(500).json({ message: "Failed to update ticket" });
  }
});

router.post("/tickets/:id/reply", requirePermission("tickets.write"), async (req: Request, res: Response) => {
  try {
    const ticketId = parseInt(req.params.id, 10);
    const { content, isInternal } = req.body;
    
    if (!content) {
      return res.status(400).json({ message: "Content is required" });
    }
    
    const ticket = await storage.getSupportTicket(ticketId);
    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }
    
    const messageData: InsertSupportMessage = {
      ticketId,
      senderId: req.session.userId!,
      senderType: "admin",
      content,
      isInternal: isInternal || false,
    };
    
    const message = await storage.createSupportMessage(messageData);
    
    if (isInternal) {
      await logAdminAction(req, "admin.note_added", {
        targetType: "ticket",
        targetId: String(ticketId),
        targetName: ticket.subject,
        organizationId: ticket.organizationId,
      });
    } else {
      await logAdminAction(req, "admin.ticket_replied", {
        targetType: "ticket",
        targetId: String(ticketId),
        targetName: ticket.subject,
        organizationId: ticket.organizationId,
      });
    }
    
    return res.status(201).json(message);
  } catch (error) {
    console.error("Reply to ticket error:", error);
    return res.status(500).json({ message: "Failed to reply to ticket" });
  }
});

router.get("/audit-logs", requirePermission("audit.read"), async (req: Request, res: Response) => {
  try {
    const { action, actorUserId, organizationId, since, page, limit } = req.query;
    
    const filters: any = {};
    if (action) filters.action = action as string;
    if (actorUserId) filters.actorUserId = parseInt(actorUserId as string, 10);
    if (organizationId) filters.organizationId = parseInt(organizationId as string, 10);
    if (since) filters.since = new Date(since as string);
    if (page) filters.page = parseInt(page as string, 10);
    if (limit) filters.limit = parseInt(limit as string, 10);
    
    const result = await storage.getAuditLogsForAdmin(filters);
    return res.json(result);
  } catch (error) {
    console.error("Get audit logs error:", error);
    return res.status(500).json({ message: "Failed to get audit logs" });
  }
});

export default router;
