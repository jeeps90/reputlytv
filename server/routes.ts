import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import bcrypt from "bcryptjs";
import multer from "multer";
import path from "path";
import fs from "fs";
import os from "os";
import crypto from "crypto";
import { storage } from "./storage";
import adminRoutes from "./adminRoutes";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { checkVideoCompatibility, convertVideoForBrowser, type CodecCheckResult } from "./videoCodecCheck";
import { isDocumentMimeType, getDocumentType, convertDocumentToImages } from "./documentConverter";
import { stripeService } from "./stripeService";
import { 
  sendWelcomeEmail, 
  sendPasswordResetEmail, 
  sendAccountClosedEmail,
  sendReviewClaimSubmittedEmail,
  sendReviewClaimApprovedEmail,
  sendReviewClaimRejectedEmail,
  sendTicketCreatedEmail,
  sendTicketReplyEmail,
  sendTicketStatusUpdateEmail
} from "./emailService";
import { 
  insertScreenSchema, insertScheduleRuleSchema, loginSchema, registerSchema,
  forgotPasswordSchema, resetPasswordSchema, userRoles, type UserRole,
  organizations, users, passwordResetTokens, insertScreenLogSchema,
  type Screen, type ScreenLog, type ScreenHealthStatus
} from "@shared/schema";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getMediaChecksum, getPresignedUploadUrl, objectExists, isR2Configured, getPublicUrl, uploadMediaToR2, uploadApkToR2, deleteApkFromR2, downloadFromR2, uploadBufferToR2, initiateMultipartUpload, uploadPart, completeMultipartUpload, abortMultipartUpload } from "./r2Storage";
import express from "express";

const MIME_TYPE_MAP: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

function getCorrectMimeType(filename: string, providedMimeType: string): string {
  const ext = path.extname(filename).toLowerCase();
  return MIME_TYPE_MAP[ext] || providedMimeType;
}

// APK upload uses memory storage so we can upload to object storage
const apkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 }, // 200MB max
  fileFilter: (_req, file, cb) => {
    if (file.originalname.endsWith(".apk")) {
      cb(null, true);
    } else {
      cb(new Error("Only .apk files are allowed"));
    }
  },
});

// Media upload uses memory storage for server-side upload to R2
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB max
  fileFilter: (_req, file, cb) => {
    const allowedMimes = [
      "image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp",
      "video/mp4", "video/webm", "video/quicktime",
      "application/pdf",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`));
    }
  },
});

// Use the same path structure as media uploads (under /objects/media/shared/)
const APK_OBJECT_PATH = "/objects/media/shared/reputly-tv-app.apk";

const objectStorageService = new ObjectStorageService();

// Helper function to refresh signed URLs for media items
async function refreshMediaUrls<T extends { objectPath?: string | null; url?: string | null }>(
  mediaItems: T[]
): Promise<T[]> {
  return Promise.all(
    mediaItems.map(async (item) => {
      if (item.objectPath) {
        try {
          const freshUrl = await objectStorageService.getSignedReadUrl(item.objectPath, 3600);
          return { ...item, url: freshUrl };
        } catch (err) {
          console.error(`Failed to refresh URL for media:`, err);
          return item;
        }
      }
      return item;
    })
  );
}

// Helper function to enrich media items with firstSlideUrl for documents
async function enrichMediaWithFirstSlide<T extends { 
  id: number; 
  mediaType?: string | null; 
  processingStatus?: string | null;
}>(
  mediaItems: T[]
): Promise<(T & { firstSlideUrl?: string | null })[]> {
  return Promise.all(
    mediaItems.map(async (item) => {
      if (item.mediaType === "document" && item.processingStatus === "ready") {
        try {
          const slides = await storage.getMediaSlides(item.id);
          const firstSlide = slides.find(s => s.slideIndex === 0);
          if (firstSlide && firstSlide.objectPath) {
            const firstSlideUrl = await objectStorageService.getSignedReadUrl(firstSlide.objectPath, 3600);
            return { ...item, firstSlideUrl };
          }
        } catch (err) {
          console.error(`Failed to get first slide for media ${item.id}:`, err);
        }
      }
      return { ...item, firstSlideUrl: null };
    })
  );
}

declare module "express-session" {
  interface SessionData {
    userId: number;
    userEmail: string;
    userRole: UserRole;
    organizationId: number | null;
  }
}

function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.session.userId) {
    return next();
  }
  return res.status(401).json({ message: "Unauthorized" });
}

function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!req.session.userRole || !allowedRoles.includes(req.session.userRole)) {
      return res.status(403).json({ message: "Forbidden: insufficient permissions" });
    }
    return next();
  };
}

const isAdmin = requireRole("admin");
// Allow customers (org owners) to manage their own content alongside admins and editors
const canManageContent = requireRole("admin", "editor", "customer");

function getCurrentDayAndTime(timezone: string = "Europe/London"): { currentDay: number; currentTime: string } {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const dayPart = parts.find((p) => p.type === "weekday")?.value;
  const hourPart = parts.find((p) => p.type === "hour")?.value || "00";
  const minutePart = parts.find((p) => p.type === "minute")?.value || "00";

  const dayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  const currentDay = dayMap[dayPart || "Mon"] ?? 1;
  const currentTime = `${hourPart}:${minutePart}`;

  return { currentDay, currentTime };
}

function isScheduleActive(
  scheduleRules: { dayOfWeek: number; startTime: string; endTime: string }[],
  timezone: string = "Europe/London"
): boolean {
  if (scheduleRules.length === 0) {
    return true;
  }

  const { currentDay, currentTime } = getCurrentDayAndTime(timezone);

  for (const rule of scheduleRules) {
    if (rule.dayOfWeek === currentDay) {
      if (currentTime >= rule.startTime && currentTime <= rule.endTime) {
        return true;
      }
    }
  }

  return false;
}

function isMediaScheduleActive(
  schedules: { daysOfWeek: number[]; startTime: string; endTime: string; isEnabled: boolean }[],
  timezone: string = "Europe/London"
): boolean {
  if (schedules.length === 0) {
    return true;
  }

  const enabledSchedules = schedules.filter(s => s.isEnabled);
  if (enabledSchedules.length === 0) {
    return true;
  }

  const { currentDay, currentTime } = getCurrentDayAndTime(timezone);

  for (const schedule of enabledSchedules) {
    if (schedule.daysOfWeek.includes(currentDay)) {
      if (currentTime >= schedule.startTime && currentTime <= schedule.endTime) {
        return true;
      }
    }
  }

  return false;
}

function computeScreenHealthStatus(screen: Screen, recentErrors: ScreenLog[]): ScreenHealthStatus {
  const now = Date.now();
  const lastSeen = screen.lastHeartbeat ? new Date(screen.lastHeartbeat).getTime() : 0;
  const offlineHours = (now - lastSeen) / (1000 * 60 * 60);
  
  if (offlineHours > 24) return "ERROR";
  if (offlineHours > 1) return "ATTENTION";
  
  const criticalErrors = recentErrors.filter(e => 
    e.eventType === "PLAYBACK_STALLED_DETECTED" || 
    e.eventType === "MEDIA_FILE_MISSING" ||
    e.level === "ERROR"
  );
  if (criticalErrors.length >= 3) return "ERROR";
  if (criticalErrors.length > 0) return "ATTENTION";
  
  return "HEALTHY";
}

const SENSITIVE_FIELD_PATTERNS = /jwt|token|password|api_key|secret|credential|auth/i;

function sanitizeLogPayload(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload);
    const sanitized = sanitizeObject(parsed);
    return JSON.stringify(sanitized);
  } catch {
    return payload;
  }
}

function sanitizeObject(obj: any): any {
  if (typeof obj !== 'object' || obj === null) return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_FIELD_PATTERNS.test(key)) {
      result[key] = "[REDACTED]";
    } else if (typeof value === 'object') {
      result[key] = sanitizeObject(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const isProduction = process.env.NODE_ENV === "production";
  
  if (isProduction) {
    app.set("trust proxy", 1);
  }
  
  // Get custom domain for cookie sharing across subdomains (e.g., tv.reputli.ai and reputli.ai)
  const customDomain = process.env.CUSTOM_DOMAIN;
  const cookieDomain = isProduction && customDomain ? `.${customDomain}` : undefined;
  
  app.use(
    session({
      secret: process.env.SESSION_SECRET || "reputly-display-secret-key-change-me",
      resave: false,
      saveUninitialized: false,
      proxy: isProduction,
      cookie: {
        secure: isProduction,
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: isProduction ? "none" : "lax",
        domain: cookieDomain,
      },
    })
  );

  // Rate limiting helper - track requests by IP
  const rateLimiters = new Map<string, { count: number; resetAt: number }>();

  function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const limiter = rateLimiters.get(key);
    
    if (!limiter || now > limiter.resetAt) {
      rateLimiters.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    
    if (limiter.count >= maxRequests) {
      return false;
    }
    
    limiter.count++;
    return true;
  }

  // Helper to get client IP
  function getClientIp(req: Request): string {
    return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || 
           req.socket.remoteAddress || 
           'unknown';
  }

  // Helper to create audit log
  async function createAuditLog(
    action: string,
    req: Request,
    targetType?: string,
    targetId?: string,
    targetName?: string,
    metadata?: Record<string, any>
  ) {
    try {
      await storage.createAuditLog({
        action: action as any,
        actorUserId: req.session.userId || null,
        actorEmail: req.session.userEmail || null,
        targetType,
        targetId,
        targetName,
        organizationId: req.session.organizationId || null,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'] || null,
        metadata: metadata ? JSON.stringify(metadata) : null,
      });
    } catch (e) {
      console.error('Failed to create audit log:', e);
    }
  }

  await storage.seedAdminUser();

  app.use("/api/admin", adminRoutes);

  app.post("/api/auth/login", async (req, res) => {
    const clientIp = getClientIp(req);
    
    // Rate limiting: max 5 attempts per IP per minute
    if (!checkRateLimit(`login:${clientIp}`, 5, 60000)) {
      return res.status(429).json({ message: "Too many login attempts. Please try again later." });
    }
    
    try {
      const data = loginSchema.parse(req.body);
      const user = await storage.getUserByEmail(data.email);
      
      if (!user) {
        // Log failed attempt
        await storage.createLoginAttempt({
          ipAddress: clientIp,
          email: data.email,
          success: false,
        });
        await createAuditLog("user.login_failed", req, "user", undefined, data.email, { reason: "user_not_found" });
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const isValid = await bcrypt.compare(data.password, user.password);
      if (!isValid) {
        // Log failed attempt
        await storage.createLoginAttempt({
          ipAddress: clientIp,
          email: data.email,
          success: false,
        });
        await createAuditLog("user.login_failed", req, "user", String(user.id), data.email, { reason: "invalid_password" });
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // Log successful attempt
      await storage.createLoginAttempt({
        ipAddress: clientIp,
        email: data.email,
        success: true,
      });

      req.session.userId = user.id;
      req.session.userEmail = user.email;
      req.session.userRole = user.role as UserRole;
      req.session.organizationId = user.organizationId;
      
      await storage.updateUserLastLogin(user.id);
      await createAuditLog("user.login", req, "user", String(user.id), user.email);
      
      // Claim any unclaimed orders matching user email
      let claimedOrders = 0;
      try {
        if (user.organizationId) {
          claimedOrders = await storage.claimOrdersForUser(user.email, user.id, user.organizationId);
          if (claimedOrders > 0) {
            console.log(`Claimed ${claimedOrders} order(s) for user ${user.email} on login`);
          }
        }
      } catch (claimErr) {
        console.error('Failed to claim orders on login:', claimErr);
      }
      
      return res.json({ 
        user: { 
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organizationId,
        },
        claimedOrders,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data" });
      }
      console.error("Login error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      const data = registerSchema.parse(req.body);
      
      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(400).json({ message: "An account with this email already exists" });
      }

      const slug = data.organizationName.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 40) + '-' + nanoid(6);

      const organization = await storage.createOrganization({
        name: data.organizationName,
        slug,
      });

      const user = await storage.createUser({
        email: data.email,
        password: data.password,
        name: data.name,
        role: "customer",
        organizationId: organization.id,
      });

      req.session.userId = user.id;
      req.session.userEmail = user.email;
      req.session.userRole = user.role as UserRole;
      req.session.organizationId = user.organizationId;

      // Create email verification token
      const verificationToken = nanoid(32);
      await storage.createEmailVerificationToken({
        userId: user.id,
        token: verificationToken,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      });

      // Audit log for registration
      await createAuditLog("user.registered", req, "user", String(user.id), user.email, {
        organizationId: organization.id,
        organizationName: organization.name,
      });

      // Send welcome email (async, don't block response)
      sendWelcomeEmail(user.email, user.name || data.name).catch(err => 
        console.error('Failed to send welcome email:', err)
      );

      // Claim any unclaimed orders for this email
      let claimedOrders = 0;
      try {
        claimedOrders = await storage.claimOrdersForUser(user.email, user.id, organization.id);
        if (claimedOrders > 0) {
          console.log(`Claimed ${claimedOrders} order(s) for user ${user.email}`);
        }
      } catch (claimErr) {
        console.error('Failed to claim orders:', claimErr);
      }

      return res.status(201).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organizationId,
        },
        organization: {
          id: organization.id,
          name: organization.name,
        },
        claimedOrders,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0]?.message || "Invalid request data" });
      }
      const errorMessage = error instanceof Error ? error.message : "";
      if (errorMessage.includes("duplicate key") || errorMessage.includes("unique constraint")) {
        return res.status(400).json({ message: "An account with this email already exists" });
      }
      console.error("Registration error:", error);
      return res.status(500).json({ message: "Failed to create account. Please try again." });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const data = forgotPasswordSchema.parse(req.body);
      const user = await storage.getUserByEmail(data.email);
      
      if (user) {
        const token = nanoid(32);
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
        
        await storage.createPasswordResetToken({
          userId: user.id,
          token,
          expiresAt,
        });

        // Send password reset email to the user's stored email (async, don't block response)
        sendPasswordResetEmail(user.email, token).catch(err =>
          console.error('Failed to send password reset email:', err)
        );
      }

      return res.json({ 
        message: "If an account exists with this email, you will receive password reset instructions." 
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid email address" });
      }
      console.error("Forgot password error:", error);
      return res.status(500).json({ message: "Failed to process request" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const data = resetPasswordSchema.parse(req.body);
      
      const resetToken = await storage.getPasswordResetToken(data.token);
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid or expired reset link" });
      }

      if (resetToken.expiresAt < new Date()) {
        return res.status(400).json({ message: "This reset link has expired" });
      }

      if (resetToken.usedAt) {
        return res.status(400).json({ message: "This reset link has already been used" });
      }

      const hashedPassword = await bcrypt.hash(data.password, 10);
      await storage.updateUserPassword(resetToken.userId, hashedPassword);
      await storage.markPasswordResetTokenUsed(resetToken.id);

      return res.json({ message: "Password has been reset successfully" });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0]?.message || "Invalid request data" });
      }
      console.error("Reset password error:", error);
      return res.status(500).json({ message: "Failed to reset password" });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    const userId = req.session.userId;
    const userEmail = req.session.userEmail;
    
    // Audit log before destroying session
    if (userId) {
      await createAuditLog("user.logout", req, "user", String(userId), userEmail);
    }
    
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Failed to logout" });
      }
      res.clearCookie("connect.sid");
      return res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", async (req, res) => {
    if (req.session.userId) {
      const user = await storage.getUserById(req.session.userId);
      if (user) {
        return res.json({ 
          user: { 
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            organizationId: user.organizationId,
          } 
        });
      }
    }
    return res.status(401).json({ message: "Not authenticated" });
  });

  app.get("/api/users", isAdmin, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const allUsers = await storage.getAllUsers(organizationId);
      return res.json(allUsers.map(u => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        organizationId: u.organizationId,
        createdAt: u.createdAt,
      })));
    } catch (error) {
      console.error("Get users error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/users", isAdmin, async (req, res) => {
    try {
      const createUserSchema = z.object({
        email: z.string().email(),
        password: z.string().min(6),
        name: z.string().optional(),
        role: z.enum(userRoles).default("viewer"),
      });
      
      const data = createUserSchema.parse(req.body);
      
      const existing = await storage.getUserByEmail(data.email);
      if (existing) {
        return res.status(400).json({ message: "User with this email already exists" });
      }
      
      const user = await storage.createUser({
        ...data,
        organizationId: req.session.organizationId,
      });
      return res.status(201).json({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId,
        createdAt: user.createdAt,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Create user error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/users/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const updateUserSchema = z.object({
        email: z.string().email().optional(),
        password: z.string().min(6).optional(),
        name: z.string().optional(),
        role: z.enum(userRoles).optional(),
      });
      
      const data = updateUserSchema.parse(req.body);
      
      const currentUser = await storage.getUserById(id);
      if (!currentUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (currentUser.organizationId !== organizationId) {
        return res.status(403).json({ message: "Cannot modify user from another organization" });
      }
      
      if (currentUser.role === "admin" && data.role && data.role !== "admin") {
        const admins = (await storage.getAllUsers(organizationId)).filter(u => u.role === "admin");
        if (admins.length <= 1) {
          return res.status(400).json({ message: "Cannot remove the last admin" });
        }
      }
      
      const updated = await storage.updateUser(id, data);
      if (!updated) {
        return res.status(404).json({ message: "User not found" });
      }
      
      return res.json({
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        organizationId: updated.organizationId,
        createdAt: updated.createdAt,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Update user error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/users/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      if (id === req.session.userId) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }
      
      const user = await storage.getUserById(id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (user.organizationId !== organizationId) {
        return res.status(403).json({ message: "Cannot delete user from another organization" });
      }
      
      if (user.role === "admin") {
        const admins = (await storage.getAllUsers(organizationId)).filter(u => u.role === "admin");
        if (admins.length <= 1) {
          return res.status(400).json({ message: "Cannot delete the last admin" });
        }
      }
      
      await storage.deleteUser(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete user error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Close own account (requires admin role for safety)
  app.post("/api/account/close", isAdmin, async (req, res) => {
    try {
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      
      if (!userId || !organizationId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      // Require password confirmation for extra security
      const { password } = req.body || {};
      if (!password) {
        return res.status(400).json({ message: "Password confirmation required" });
      }

      const user = await storage.getUserById(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Verify password
      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid password" });
      }

      const userEmail = user.email;
      const userName = user.name || '';

      // Get subscription ID before deletion
      const org = await storage.getOrganization(organizationId);
      const subscriptionId = org?.stripeSubscriptionId;

      // Delete all organization data first (transactional)
      await storage.deleteOrganizationData(organizationId);

      // Cancel Stripe subscription after data deletion succeeds
      if (subscriptionId) {
        try {
          await stripeService.cancelSubscription(subscriptionId);
        } catch (stripeErr) {
          // Log but don't fail - data is already deleted
          console.error('Error cancelling subscription during account closure:', stripeErr);
        }
      }

      // Destroy session
      req.session.destroy((err) => {
        if (err) console.error('Session destroy error:', err);
      });
      res.clearCookie("connect.sid");

      // Send account closed confirmation email only after everything succeeds
      sendAccountClosedEmail(userEmail, userName).catch(err =>
        console.error('Failed to send account closed email:', err)
      );

      return res.json({ message: "Account has been closed successfully" });
    } catch (error) {
      console.error("Close account error:", error);
      return res.status(500).json({ message: "Failed to close account" });
    }
  });

  app.get("/api/dashboard", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      await storage.updateScreensOnlineStatus();
      const allScreens = await storage.getAllScreens(organizationId);
      const allMedia = await storage.getAllMedia(organizationId);
      const mediaWithFreshUrls = await refreshMediaUrls(allMedia);
      
      let hasScreenWithMedia = false;
      for (const screen of allScreens) {
        const screenMedia = await storage.getScreenMedia(screen.id);
        if (screenMedia.length > 0) {
          hasScreenWithMedia = true;
          break;
        }
      }
      
      return res.json({
        totalScreens: allScreens.length,
        activeScreens: allScreens.filter(s => s.isActive).length,
        onlineScreens: allScreens.filter(s => s.isOnline).length,
        totalMedia: allMedia.length,
        screens: allScreens,
        media: mediaWithFreshUrls,
        hasScreenWithMedia,
      });
    } catch (error) {
      console.error("Dashboard error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/screens", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const allScreens = await storage.getAllScreens(organizationId);
      return res.json(allScreens);
    } catch (error) {
      console.error("Get screens error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/screens/:id", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      const screen = await storage.getScreenWithMedia(id);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }
      
      if (screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Refresh signed URLs for playlist media items
      const playlistWithFreshUrls = await refreshMediaUrls(screen.playlist);
      
      return res.json({ ...screen, playlist: playlistWithFreshUrls });
    } catch (error) {
      console.error("Get screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const userRole = req.session.userRole;
      
      // Admin users are exempt from all subscription requirements
      const isAdmin = userRole === 'admin';
      
      if (organizationId && !isAdmin) {
        const org = await storage.getOrganization(organizationId);
        if (org) {
          // Default organization is also exempt from subscription requirements
          const isDefaultOrg = org.slug === 'default';
          
          if (!isDefaultOrg) {
            const isActive = org.subscriptionStatus === 'active';
            
            if (!isActive) {
              return res.status(402).json({ 
                message: "Active subscription required",
                error: "subscription_required",
                detail: "Please subscribe to add screens to your account.",
              });
            }
            
            const currentScreens = await storage.getAllScreens(organizationId);
            if (currentScreens.length >= (org.screenLimit || 0)) {
              return res.status(402).json({ 
                message: "Screen limit reached",
                error: "screen_limit_reached",
                detail: `You have ${currentScreens.length} screens and your plan allows ${org.screenLimit}. Please upgrade to add more screens.`,
              });
            }
          }
        }
      }
      
      const data = insertScreenSchema.parse(req.body);
      const screen = await storage.createScreen({
        ...data,
        organizationId: req.session.organizationId,
      });
      return res.status(201).json(screen);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Create screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:id", canManageContent, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      const data = insertScreenSchema.partial().parse(req.body);
      
      const existing = await storage.getScreen(id);
      if (!existing) {
        return res.status(404).json({ message: "Screen not found" });
      }
      if (existing.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const screen = await storage.updateScreen(id, data);
      return res.json(screen);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data" });
      }
      console.error("Update screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/screens/:id", canManageContent, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const existing = await storage.getScreen(id);
      if (!existing) {
        return res.status(404).json({ message: "Screen not found" });
      }
      if (existing.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteScreen(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens/:id/media", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      const { mediaIds } = req.body as { mediaIds: number[] };
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
        return res.status(400).json({ message: "mediaIds array is required" });
      }
      
      await storage.addMediaToScreen(screenId, mediaIds);
      return res.status(201).json({ message: "Media added" });
    } catch (error) {
      console.error("Add media to screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/screens/:screenId/media/:mediaId", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.removeMediaFromScreen(screenId, mediaId);
      return res.status(204).send();
    } catch (error) {
      console.error("Remove media from screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:screenId/media/:mediaId/reorder", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const organizationId = req.session.organizationId;
      const { direction } = req.body as { direction: "up" | "down" };
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (direction !== "up" && direction !== "down") {
        return res.status(400).json({ message: "direction must be 'up' or 'down'" });
      }
      
      await storage.reorderScreenMedia(screenId, mediaId, direction);
      return res.json({ message: "Reordered" });
    } catch (error) {
      console.error("Reorder media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:screenId/media/:mediaId/duration", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const organizationId = req.session.organizationId;
      const { duration } = req.body as { duration: number };
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (typeof duration !== "number" || duration < 1 || duration > 3600) {
        return res.status(400).json({ message: "Duration must be between 1 and 3600 seconds" });
      }
      
      await storage.updateScreenMediaDuration(screenId, mediaId, duration);
      return res.json({ message: "Duration updated" });
    } catch (error) {
      console.error("Update duration error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens/:id/schedule", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const data = insertScheduleRuleSchema.omit({ screenId: true }).parse(req.body);
      const rule = await storage.createScheduleRule({ ...data, screenId });
      return res.status(201).json(rule);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data" });
      }
      console.error("Create schedule rule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/screens/:screenId/schedule/:ruleId", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const ruleId = parseInt(req.params.ruleId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteScheduleRule(ruleId);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete schedule rule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Rotate screen token (generates new token, invalidates old)
  app.post("/api/screens/:id/rotate-token", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updatedScreen = await storage.rotateScreenToken(screenId);
      
      await createAuditLog("screen.token_rotated", req, "screen", String(screenId), screen.name);
      
      return res.json(updatedScreen);
    } catch (error) {
      console.error("Rotate screen token error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Unpair screen (clears device association)
  app.post("/api/screens/:id/unpair", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updatedScreen = await storage.unpairScreen(screenId);
      
      await createAuditLog("screen.unpaired", req, "screen", String(screenId), screen.name, {
        previousDeviceId: screen.deviceId,
      });
      
      return res.json({ success: true, screen: updatedScreen });
    } catch (error) {
      console.error("Unpair screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Reset screen (unpair + rotate token)
  app.post("/api/screens/:id/reset", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Unpair first
      await storage.unpairScreen(screenId);
      await createAuditLog("screen.unpaired", req, "screen", String(screenId), screen.name, {
        previousDeviceId: screen.deviceId,
      });
      
      // Then rotate token
      const updatedScreen = await storage.rotateScreenToken(screenId);
      await createAuditLog("screen.token_rotated", req, "screen", String(screenId), screen.name);
      
      return res.json({ success: true, screen: updatedScreen });
    } catch (error) {
      console.error("Reset screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/screens/:screenId/media/:mediaId/schedules", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const screenMediaId = await storage.getScreenMediaId(screenId, mediaId);
      if (!screenMediaId) {
        return res.status(404).json({ message: "Media not found in screen playlist" });
      }
      
      const schedules = await storage.getMediaSchedules(screenMediaId);
      return res.json(schedules);
    } catch (error) {
      console.error("Get media schedules error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens/:screenId/media/:mediaId/schedules", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const screenMediaId = await storage.getScreenMediaId(screenId, mediaId);
      if (!screenMediaId) {
        return res.status(404).json({ message: "Media not found in screen playlist" });
      }
      
      const { daysOfWeek, startTime, endTime, isEnabled } = req.body;
      
      if (!daysOfWeek || !Array.isArray(daysOfWeek) || !startTime || !endTime) {
        return res.status(400).json({ message: "Missing required fields: daysOfWeek, startTime, endTime" });
      }
      
      const schedule = await storage.createMediaSchedule({
        screenMediaId,
        daysOfWeek,
        startTime,
        endTime,
        isEnabled: isEnabled !== false,
      });
      
      return res.status(201).json(schedule);
    } catch (error) {
      console.error("Create media schedule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:screenId/media/:mediaId/schedules/:scheduleId", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const scheduleId = parseInt(req.params.scheduleId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { daysOfWeek, startTime, endTime, isEnabled } = req.body;
      const updates: Record<string, unknown> = {};
      
      if (daysOfWeek !== undefined) updates.daysOfWeek = daysOfWeek;
      if (startTime !== undefined) updates.startTime = startTime;
      if (endTime !== undefined) updates.endTime = endTime;
      if (isEnabled !== undefined) updates.isEnabled = isEnabled;
      
      const updated = await storage.updateMediaSchedule(scheduleId, updates);
      if (!updated) {
        return res.status(404).json({ message: "Schedule not found" });
      }
      
      return res.json(updated);
    } catch (error) {
      console.error("Update media schedule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/screens/:screenId/media/:mediaId/schedules/:scheduleId", canManageContent, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const scheduleId = parseInt(req.params.scheduleId);
      const organizationId = req.session.organizationId;
      
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteMediaSchedule(scheduleId);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete media schedule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/media", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const allMedia = await storage.getAllMedia(organizationId);
      const mediaWithFreshUrls = await refreshMediaUrls(allMedia);
      const mediaWithFirstSlide = await enrichMediaWithFirstSlide(mediaWithFreshUrls);
      return res.json(mediaWithFirstSlide);
    } catch (error) {
      console.error("Get media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/objects/upload", canManageContent, async (req, res) => {
    // Rate limiting: 30 requests per IP per minute
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`upload:${clientIp}`, 30, 60000)) {
      return res.status(429).json({ message: "Too many upload requests. Please try again later." });
    }
    
    console.log("Upload URL request - org:", req.session.organizationId, "user:", req.session.userId);
    try {
      const organizationId = req.session.organizationId;
      
      const { contentType, filename } = req.body || {};
      
      if (isR2Configured()) {
        const { uploadUrl, objectKey, publicUrl } = await getPresignedUploadUrl(organizationId, 900, contentType, filename);
        console.log("R2 Upload URL generated:", objectKey);
        return res.json({ uploadURL: uploadUrl, objectPath: objectKey, publicUrl });
      }
      
      // Fallback to Replit object storage for development
      const { uploadURL, objectPath } = await objectStorageService.getObjectEntityUploadURL(organizationId);
      console.log("Upload URL generated:", objectPath);
      return res.json({ uploadURL, objectPath });
    } catch (error: any) {
      console.error("Get upload URL error:", error);
      const message = error?.message || "Failed to get upload URL";
      return res.status(500).json({ message });
    }
  });

  app.post("/api/media/upload-init", canManageContent, async (req, res) => {
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`upload:${clientIp}`, 30, 60000)) {
      return res.status(429).json({ message: "Too many upload requests." });
    }

    try {
      const { filename, contentType } = req.body;
      if (!filename || !contentType) {
        return res.status(400).json({ message: "filename and contentType are required" });
      }

      const organizationId = req.session.organizationId;

      if (!isR2Configured()) {
        return res.status(400).json({ message: "Chunked upload requires R2 storage" });
      }

      const { uploadId, objectKey } = await initiateMultipartUpload(filename, contentType, organizationId);
      return res.json({ uploadId, objectKey });
    } catch (error: any) {
      console.error("Upload init error:", error);
      return res.status(500).json({ message: error?.message || "Failed to initiate upload" });
    }
  });

  app.post("/api/media/upload-chunk", canManageContent, express.raw({ type: "application/octet-stream", limit: "10mb" }), async (req, res) => {
    try {
      const uploadId = req.headers["x-upload-id"] as string;
      const objectKey = req.headers["x-object-key"] as string;
      const partNumber = parseInt(req.headers["x-part-number"] as string, 10);

      if (!uploadId || !objectKey || isNaN(partNumber)) {
        return res.status(400).json({ message: "Missing required headers: x-upload-id, x-object-key, x-part-number" });
      }

      const body = req.body as Buffer;
      if (!body || body.length === 0) {
        return res.status(400).json({ message: "Empty chunk" });
      }

      const result = await uploadPart(objectKey, uploadId, partNumber, body);
      return res.json(result);
    } catch (error: any) {
      console.error("Upload chunk error:", error);
      return res.status(500).json({ message: error?.message || "Failed to upload chunk" });
    }
  });

  app.post("/api/media/upload-complete", canManageContent, async (req, res) => {
    try {
      const { uploadId, objectKey, parts, filename, mimeType, size } = req.body;

      if (!uploadId || !objectKey || !parts || !filename) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      await completeMultipartUpload(objectKey, uploadId, parts);

      const organizationId = req.session.organizationId!;
      const publicUrl = getPublicUrl(objectKey);

      const correctMimeType = getCorrectMimeType(filename, mimeType || "application/octet-stream");

      const isDocument = isDocumentMimeType(correctMimeType);
      const isVideo = correctMimeType.startsWith("video/");
      let mediaType: "image" | "video" | "document" = "image";
      let processingStatus: "pending" | "ready" = "ready";

      if (isDocument) {
        mediaType = "document";
        processingStatus = "pending";
      } else if (isVideo) {
        mediaType = "video";
      }

      const mediaItem = await storage.createMedia({
        filenameOriginal: filename,
        objectPath: objectKey,
        url: publicUrl,
        mimeType: correctMimeType,
        sizeBytes: size || 0,
        organizationId,
        mediaType,
        processingStatus,
      });

      console.log(`Media created via chunked upload: id=${mediaItem.id}, filename=${filename}, path=${objectKey}`);
      return res.json(mediaItem);
    } catch (error: any) {
      console.error("Upload complete error:", error);
      return res.status(500).json({ message: error?.message || "Failed to complete upload" });
    }
  });

  // Server-side upload endpoint - bypasses CORS issues with R2 presigned URLs
  app.post("/api/media/upload", canManageContent, mediaUpload.single("file"), async (req, res) => {
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`upload:${clientIp}`, 30, 60000)) {
      return res.status(429).json({ message: "Too many upload requests. Please try again later." });
    }

    try {
      const organizationId = req.session.organizationId;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ message: "No file provided" });
      }

      console.log(`Server-side upload: ${file.originalname}, size: ${file.size}, type: ${file.mimetype}`);

      const correctMimeType = getCorrectMimeType(file.originalname, file.mimetype);
      let objectPath: string;
      let mediaUrl: string;

      // Upload to R2 for production, Replit object storage for development
      if (isR2Configured()) {
        const result = await uploadMediaToR2(file.buffer, file.originalname, correctMimeType, organizationId);
        objectPath = result.key;
        mediaUrl = result.url;
        console.log(`Uploaded to R2: ${objectPath}`);
      } else {
        // Fallback to Replit object storage
        const { uploadURL, objectPath: path } = await objectStorageService.getObjectEntityUploadURL(organizationId);
        objectPath = path;
        
        // Upload file to the signed URL
        const uploadResponse = await fetch(uploadURL, {
          method: "PUT",
          body: file.buffer,
          headers: { "Content-Type": correctMimeType },
        });
        
        if (!uploadResponse.ok) {
          throw new Error(`Failed to upload to storage: ${uploadResponse.status}`);
        }
        
        mediaUrl = await objectStorageService.getSignedReadUrl(objectPath, 86400);
        console.log(`Uploaded to Replit storage: ${objectPath}`);
      }

      // Determine media type and processing status
      const isDocument = isDocumentMimeType(correctMimeType);
      const isVideo = correctMimeType.startsWith("video/");
      let mediaType: "image" | "video" | "document" = "image";
      let processingStatus: "pending" | "ready" = "ready";

      if (isDocument) {
        mediaType = "document";
        processingStatus = "pending";
      } else if (isVideo) {
        mediaType = "video";
      }

      const mediaItem = await storage.createMedia({
        filenameOriginal: file.originalname,
        objectPath: objectPath,
        url: mediaUrl,
        mimeType: correctMimeType,
        sizeBytes: file.size,
        organizationId,
        mediaType,
        processingStatus,
      });

      console.log(`Media created via server upload: id=${mediaItem.id}, filename=${file.originalname}`);
      return res.status(201).json(mediaItem);
    } catch (error: any) {
      console.error("Server upload error:", error);
      return res.status(500).json({ message: error?.message || "Upload failed" });
    }
  });

  app.post("/api/media/confirm", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const { objectPath, filename, mimeType, size } = req.body;
      
      if (!objectPath || !filename || !mimeType) {
        return res.status(400).json({ message: "Missing required fields: objectPath, filename, mimeType" });
      }

      // CRITICAL FIX: Verify the file actually exists before creating DB record
      // Use R2 for production, Replit object storage for development
      if (isR2Configured()) {
        try {
          const exists = await objectExists(objectPath);
          if (!exists) {
            console.error(`File not found in R2 storage: ${objectPath}`);
            return res.status(400).json({ message: "Upload failed - file not found in storage. Please try again." });
          }
        } catch (verifyError) {
          console.error(`R2 file verification failed: ${objectPath}`, verifyError);
          return res.status(400).json({ message: "Upload verification failed. Please try again." });
        }
      } else {
        try {
          const file = await objectStorageService.getObjectEntityFile(objectPath);
          const [exists] = await file.exists();
          if (!exists) {
            console.error(`File not found in storage: ${objectPath}`);
            return res.status(400).json({ message: "Upload failed - file not found in storage. Please try again." });
          }
        } catch (verifyError) {
          console.error(`File verification failed: ${objectPath}`, verifyError);
          return res.status(400).json({ message: "Upload verification failed. Please try again." });
        }
      }

      // CRITICAL FIX: Use correct MIME type based on file extension, not browser-provided
      const correctMimeType = getCorrectMimeType(filename, mimeType);
      
      // Determine media type and processing status
      const isDocument = isDocumentMimeType(correctMimeType);
      const isVideo = correctMimeType.startsWith("video/");
      let mediaType: "image" | "video" | "document" = "image";
      let processingStatus: "pending" | "ready" = "ready";
      
      if (isDocument) {
        mediaType = "document";
        processingStatus = "pending";
      } else if (isVideo) {
        mediaType = "video";
      }
      
      // Generate URL for initial display
      // For R2, use public URL; for Replit storage, use signed URL
      let mediaUrl: string;
      if (isR2Configured()) {
        mediaUrl = getPublicUrl(objectPath);
      } else {
        mediaUrl = await objectStorageService.getSignedReadUrl(objectPath, 86400);
      }
      
      const mediaItem = await storage.createMedia({
        filenameOriginal: filename,
        objectPath: objectPath,
        url: mediaUrl,
        mimeType: correctMimeType,
        sizeBytes: size || 0,
        organizationId,
        mediaType,
        processingStatus,
      });
      
      console.log(`Media created: id=${mediaItem.id}, filename=${filename}, path=${objectPath}, mimeType=${correctMimeType}, type=${mediaType}, status=${processingStatus}`);
      return res.status(201).json(mediaItem);
    } catch (error) {
      console.error("Confirm media error:", error);
      return res.status(500).json({ message: "Failed to confirm upload" });
    }
  });

  // Process document (PDF/PPT) - converts to images
  app.post("/api/media/:id/process", canManageContent, async (req, res) => {
    const mediaId = parseInt(req.params.id);
    const organizationId = req.session.organizationId;
    
    if (isNaN(mediaId)) {
      return res.status(400).json({ message: "Invalid media ID" });
    }
    
    try {
      const mediaItem = await storage.getMediaById(mediaId, organizationId);
      if (!mediaItem) {
        return res.status(404).json({ message: "Media not found" });
      }
      
      if (mediaItem.mediaType !== "document") {
        return res.status(400).json({ message: "Only documents can be processed" });
      }
      
      if (mediaItem.processingStatus === "processing") {
        return res.status(400).json({ message: "Document is already being processed" });
      }
      
      if (mediaItem.processingStatus === "ready") {
        return res.json({ message: "Document already processed", mediaItem });
      }
      
      // Update status to processing with stage tracking
      await storage.updateMedia(mediaId, { 
        processingStatus: "processing",
        processingStage: "upload_received",
        processingStartedAt: new Date(),
        processingError: null, // Clear any previous error
      });
      
      // Refetch to get the updated media row (not stale data)
      const updatedMediaItem = await storage.getMediaById(mediaId, organizationId);
      if (!updatedMediaItem) {
        return res.status(500).json({ message: "Media not found after update" });
      }
      
      // Start processing in background (don't await)
      processDocumentInBackground(updatedMediaItem, organizationId).catch(err => {
        console.error(`Background document processing failed for media ${mediaId}:`, err);
      });
      
      return res.json({ message: "Document processing started", mediaId });
    } catch (error) {
      console.error("Process document error:", error);
      return res.status(500).json({ message: "Failed to start document processing" });
    }
  });
  
  // Background document processing function
  async function processDocumentInBackground(mediaItem: any, organizationId: number | null | undefined) {
    const tempDir = os.tmpdir();
    const safeFilename = path.basename(mediaItem.filenameOriginal).replace(/[^a-zA-Z0-9.-]/g, '_');
    const tempFile = path.join(tempDir, `doc-${nanoid()}-${safeFilename}`);
    const startTime = Date.now();
    const storageBackend = isR2Configured() ? "R2" : "Replit";
    const extension = path.extname(mediaItem.filenameOriginal).toLowerCase();
    const isPptx = extension === '.ppt' || extension === '.pptx';
    
    // Structured lifecycle logging
    const logStage = (stage: string, details?: Record<string, any>) => {
      const elapsed = Date.now() - startTime;
      console.log(JSON.stringify({
        event: "DOC_PROCESS",
        stage,
        mediaId: mediaItem.id,
        filename: mediaItem.filenameOriginal,
        extension,
        mimeType: mediaItem.mimeType,
        fileSize: mediaItem.sizeBytes,
        storageBackend,
        elapsedMs: elapsed,
        timestamp: new Date().toISOString(),
        ...details,
      }));
    };
    
    logStage("PROCESSING_STARTED");
    console.log(`[DOC-PROCESS] Starting processing for media ID ${mediaItem.id}`);
    console.log(`[DOC-PROCESS] Original filename: ${mediaItem.filenameOriginal}`);
    console.log(`[DOC-PROCESS] MIME type: ${mediaItem.mimeType}`);
    console.log(`[DOC-PROCESS] Extension: ${extension}`);
    console.log(`[DOC-PROCESS] Is PPTX: ${isPptx}`);
    console.log(`[DOC-PROCESS] Object path: ${mediaItem.objectPath}`);
    console.log(`[DOC-PROCESS] File size: ${mediaItem.sizeBytes} bytes`);
    console.log(`[DOC-PROCESS] Temp file: ${tempFile}`);
    console.log(`[DOC-PROCESS] Storage backend: ${storageBackend}`);
    
    try {
      // Update stage to file_stored
      await storage.updateMedia(mediaItem.id, { processingStage: "file_stored" });
      
      // Download file from appropriate storage backend
      if (isR2Configured()) {
        logStage("DOWNLOAD_STARTED", { source: "R2" });
        console.log(`[DOC-PROCESS] Downloading from R2: ${mediaItem.objectPath}`);
        try {
          const buffer = await downloadFromR2(mediaItem.objectPath);
          if (!buffer) {
            throw new Error(`File not found in R2 storage: ${mediaItem.objectPath}`);
          }
          fs.writeFileSync(tempFile, buffer);
          logStage("DOWNLOAD_COMPLETED", { bytesDownloaded: buffer.length });
          console.log(`[DOC-PROCESS] Downloaded ${buffer.length} bytes from R2`);
        } catch (r2Error: any) {
          logStage("DOWNLOAD_FAILED", { error: r2Error.message });
          console.error(`[DOC-PROCESS] R2 download error:`, r2Error);
          throw new Error(`Failed to download from R2: ${r2Error.message}`);
        }
      } else {
        logStage("DOWNLOAD_STARTED", { source: "Replit" });
        console.log(`[DOC-PROCESS] Downloading from Replit object storage: ${mediaItem.objectPath}`);
        const file = await objectStorageService.getObjectEntityFile(mediaItem.objectPath);
        const [exists] = await file.exists();
        if (!exists) {
          throw new Error(`File not found in Replit storage: ${mediaItem.objectPath}`);
        }
        
        await new Promise<void>((resolve, reject) => {
          const writeStream = fs.createWriteStream(tempFile);
          file.createReadStream()
            .on("error", (err) => {
              console.error(`[DOC-PROCESS] Stream error:`, err);
              reject(err);
            })
            .pipe(writeStream)
            .on("finish", () => {
              logStage("DOWNLOAD_COMPLETED");
              console.log(`[DOC-PROCESS] Download complete`);
              resolve();
            })
            .on("error", reject);
        });
      }
      
      // Verify temp file exists and has content
      const tempStats = fs.statSync(tempFile);
      console.log(`[DOC-PROCESS] Temp file size: ${tempStats.size} bytes`);
      if (tempStats.size === 0) {
        throw new Error("Downloaded file is empty");
      }
      
      // Update stage to conversion_started
      await storage.updateMedia(mediaItem.id, { processingStage: "conversion_started" });
      logStage("CONVERSION_STARTED", { isPptx });
      
      // Convert document to images
      console.log(`[DOC-PROCESS] Starting conversion...`);
      const result = await convertDocumentToImages(tempFile, mediaItem.mimeType);
      
      if (!result.success) {
        const failureStage = result.timedOut ? "timeout_triggered" : "conversion_failed";
        logStage(result.timedOut ? "TIMEOUT_TRIGGERED" : "CONVERSION_FAILED", { 
          error: result.error,
          timedOut: result.timedOut,
          conversionStage: result.stage,
        });
        console.error(`[DOC-PROCESS] Conversion failed: ${result.error}`);
        
        // Determine user-friendly error message
        let userError = result.error || "Conversion failed";
        if (result.timedOut) {
          userError = "PowerPoint conversion timed out. Please upload a smaller file or export as PDF.";
        } else if (isPptx && result.error?.includes("LibreOffice")) {
          userError = "PowerPoint conversion failed. Please try exporting as PDF and upload that instead.";
        }
        
        await storage.updateMedia(mediaItem.id, { 
          processingStatus: "failed",
          processingStage: failureStage,
          processingError: userError,
        });
        return;
      }
      
      // Update stage to conversion_in_progress (for slide upload)
      await storage.updateMedia(mediaItem.id, { processingStage: "conversion_in_progress" });
      logStage("CONVERSION_IN_PROGRESS", { slideCount: result.slideCount });
      
      console.log(`[DOC-PROCESS] Conversion successful: ${result.slideCount} slides`);
      
      // Upload each slide as a separate media item
      const baseDir = path.dirname(mediaItem.objectPath);
      const docId = nanoid(8);
      
      for (const slide of result.slides) {
        const slideFilename = `slide-${String(slide.index + 1).padStart(3, "0")}.png`;
        let slideUrl: string;
        let slideObjectPath: string;
        
        if (isR2Configured()) {
          // Upload to R2
          slideObjectPath = `${baseDir}/slides/${docId}/${slideFilename}`;
          const uploadResult = await uploadBufferToR2(slide.buffer, slideObjectPath, "image/png");
          slideUrl = uploadResult.url;
          console.log(`[DOC-PROCESS] Uploaded slide ${slide.index + 1} to R2: ${slideObjectPath}`);
        } else {
          // Upload to Replit object storage
          slideObjectPath = `${baseDir}/slides/${docId}/${slideFilename}`;
          const slideFile = await objectStorageService.getObjectEntityFile(slideObjectPath);
          await slideFile.save(slide.buffer, { contentType: "image/png" });
          slideUrl = await objectStorageService.getSignedReadUrl(slideObjectPath, 86400);
          console.log(`[DOC-PROCESS] Uploaded slide ${slide.index + 1} to Replit storage`);
        }
        
        // Create media record for the slide
        await storage.createMedia({
          filenameOriginal: slideFilename,
          objectPath: slideObjectPath,
          url: slideUrl,
          mimeType: "image/png",
          sizeBytes: slide.buffer.length,
          organizationId,
          mediaType: "image",
          processingStatus: "ready",
          parentMediaId: mediaItem.id,
          slideIndex: slide.index,
        });
      }
      
      // Update parent document as ready
      await storage.updateMedia(mediaItem.id, { 
        processingStatus: "ready",
        processingStage: "conversion_completed",
        slideCount: result.slideCount,
      });
      
      logStage("CONVERSION_COMPLETED", { slideCount: result.slideCount });
      console.log(`[DOC-PROCESS] SUCCESS: ${mediaItem.filenameOriginal} - ${result.slideCount} slides created`);
    } catch (error: any) {
      const elapsed = Date.now() - startTime;
      console.error(`[DOC-PROCESS] FAILED for media ${mediaItem.id}:`, error);
      console.error(`[DOC-PROCESS] Error stack:`, error.stack);
      
      // Structured error logging
      console.log(JSON.stringify({
        event: "DOC_PROCESS",
        stage: "PROCESSING_FAILED",
        mediaId: mediaItem.id,
        filename: mediaItem.filenameOriginal,
        extension,
        mimeType: mediaItem.mimeType,
        fileSize: mediaItem.sizeBytes,
        storageBackend,
        elapsedMs: elapsed,
        timestamp: new Date().toISOString(),
        error: error.message,
        stack: error.stack,
      }));
      
      // Determine user-friendly error
      let userError = error.message || "Processing failed";
      if (isPptx) {
        userError = "PowerPoint conversion failed. Please try exporting as PDF and upload that instead.";
      }
      
      await storage.updateMedia(mediaItem.id, { 
        processingStatus: "failed",
        processingStage: "conversion_failed",
        processingError: userError,
      });
    } finally {
      // Clean up temp file
      if (fs.existsSync(tempFile)) {
        try { 
          fs.unlinkSync(tempFile);
          console.log(`[DOC-PROCESS] Cleaned up temp file`);
        } catch {}
      }
    }
  }

  // Schema for codec check
  const codecCheckSchema = z.object({
    objectPath: z.string().min(1).startsWith("/objects/"),
  });

  // Helper to validate objectPath belongs to organization (prevents path traversal)
  function validateObjectPathForOrg(objectPath: string, organizationId: number | null | undefined): boolean {
    if (!organizationId) return false;
    // Normalize path to prevent traversal attacks
    const normalizedPath = path.posix.normalize(objectPath);
    // Check for traversal attempts
    if (normalizedPath.includes('..')) return false;
    // Check that the path matches the expected pattern exactly
    const expectedPattern = `/objects/media/org-${organizationId}/`;
    return normalizedPath.startsWith(expectedPattern);
  }

  // Video codec check - validates if a video file is browser-compatible
  app.post("/api/media/check-codec", canManageContent, async (req, res) => {
    console.log("Codec check request body:", req.body);
    
    const parseResult = codecCheckSchema.safeParse(req.body);
    if (!parseResult.success) {
      console.log("Codec check validation failed:", parseResult.error);
      return res.status(400).json({ message: "Invalid objectPath format" });
    }
    
    const { objectPath } = parseResult.data;
    const organizationId = req.session.organizationId;
    console.log("Codec check for:", objectPath, "org:", organizationId);
    
    // Validate object path belongs to this organization (prevents path traversal)
    if (!validateObjectPathForOrg(objectPath, organizationId)) {
      console.log("Path validation failed for:", objectPath, "expected org:", organizationId);
      return res.status(403).json({ message: "Access denied to this file" });
    }
    
    const tempDir = os.tmpdir();
    const tempFile = path.join(tempDir, `codec-check-${nanoid()}.mp4`);
    
    try {
      // Download file from storage to temp location
      const file = await objectStorageService.getObjectEntityFile(objectPath);
      const [exists] = await file.exists();
      if (!exists) {
        return res.status(404).json({ message: "File not found in storage" });
      }
      
      // Download to temp file
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(tempFile);
        file.createReadStream()
          .on("error", reject)
          .pipe(writeStream)
          .on("finish", resolve)
          .on("error", reject);
      });
      
      // Check codec compatibility
      const result = await checkVideoCompatibility(tempFile);
      
      return res.json(result);
    } catch (error: any) {
      console.error("Codec check error:", error);
      return res.status(500).json({ message: error.message || "Failed to check video codec" });
    } finally {
      // Always clean up temp file
      if (fs.existsSync(tempFile)) {
        try { fs.unlinkSync(tempFile); } catch {}
      }
    }
  });

  // Schema for video conversion
  const convertSchema = z.object({
    objectPath: z.string().min(1).startsWith("/objects/"),
    filename: z.string().min(1),
  });

  // Video conversion - converts incompatible video to browser-safe format
  // After conversion, creates the media record and returns it
  app.post("/api/media/convert", canManageContent, async (req, res) => {
    const parseResult = convertSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ message: "Invalid objectPath or filename format" });
    }
    
    const { objectPath, filename } = parseResult.data;
    const organizationId = req.session.organizationId;
    
    // Validate object path belongs to this organization (prevents path traversal)
    if (!validateObjectPathForOrg(objectPath, organizationId)) {
      return res.status(403).json({ message: "Access denied to this file" });
    }
    
    const tempDir = os.tmpdir();
    const inputFile = path.join(tempDir, `convert-input-${nanoid()}.mp4`);
    const outputFile = path.join(tempDir, `convert-output-${nanoid()}.mp4`);
    
    try {
      // Download file from storage
      const file = await objectStorageService.getObjectEntityFile(objectPath);
      const [exists] = await file.exists();
      if (!exists) {
        return res.status(404).json({ message: "File not found in storage" });
      }
      
      // Download to temp file
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(inputFile);
        file.createReadStream()
          .on("error", reject)
          .pipe(writeStream)
          .on("finish", resolve)
          .on("error", reject);
      });
      
      console.log(`Converting video: ${filename}`);
      
      // Convert video
      await convertVideoForBrowser(inputFile, outputFile);
      
      // Verify converted video codec
      const { checkVideoCompatibility } = await import("./videoCodecCheck");
      const verifyResult = await checkVideoCompatibility(outputFile);
      console.log(`Converted video codec info:`, JSON.stringify(verifyResult.info, null, 2));
      
      console.log(`Video conversion complete: ${filename}`);
      
      // Delete original from storage
      await objectStorageService.deleteObject(objectPath);
      
      // Upload converted file back to storage with same path
      const outputBuffer = fs.readFileSync(outputFile);
      const newSize = fs.statSync(outputFile).size;
      
      // Re-upload to the same object path
      await objectStorageService.uploadBuffer(objectPath, outputBuffer, "video/mp4");
      
      console.log(`Converted video uploaded: ${objectPath} (${newSize} bytes)`);
      
      // Create the media record with the correct size
      const signedUrl = await objectStorageService.getSignedReadUrl(objectPath, 86400);
      
      const mediaItem = await storage.createMedia({
        filenameOriginal: filename,
        objectPath: objectPath,
        url: signedUrl,
        mimeType: "video/mp4",
        sizeBytes: newSize,
        organizationId,
      });
      
      console.log(`Media created after conversion: id=${mediaItem.id}, filename=${filename}, size=${newSize}`);
      
      return res.status(201).json({
        success: true,
        message: "Video converted successfully",
        media: mediaItem,
      });
    } catch (error: any) {
      console.error("Video conversion error:", error);
      return res.status(500).json({ message: error.message || "Failed to convert video" });
    } finally {
      // Always clean up temp files
      if (fs.existsSync(inputFile)) {
        try { fs.unlinkSync(inputFile); } catch {}
      }
      if (fs.existsSync(outputFile)) {
        try { fs.unlinkSync(outputFile); } catch {}
      }
    }
  });

  app.delete("/api/media/:id", canManageContent, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      const mediaItem = await storage.getMedia(id);
      if (!mediaItem) {
        return res.status(404).json({ message: "Media not found" });
      }
      if (mediaItem.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (mediaItem.objectPath) {
        try {
          await objectStorageService.deleteObject(mediaItem.objectPath);
        } catch (storageError) {
          console.error("Failed to delete from storage:", storageError);
        }
      }
      
      await storage.deleteMedia(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/media/:id", canManageContent, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid media ID" });
      }
      
      const mediaItem = await storage.getMedia(id);
      if (!mediaItem) {
        return res.status(404).json({ message: "Media not found" });
      }
      if (mediaItem.organizationId !== organizationId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (mediaItem.mediaType !== "document") {
        return res.status(400).json({ message: "slideDuration can only be updated for documents" });
      }
      
      const { slideDuration } = req.body;
      
      if (slideDuration === undefined) {
        return res.status(400).json({ message: "slideDuration is required" });
      }
      
      const duration = parseInt(slideDuration);
      if (isNaN(duration) || duration < 5 || duration > 300) {
        return res.status(400).json({ message: "slideDuration must be between 5 and 300 seconds" });
      }
      
      const updated = await storage.updateMedia(id, { slideDuration: duration });
      return res.json(updated);
    } catch (error) {
      console.error("Update media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/objects/:objectPath(*)", isAuthenticated, async (req, res) => {
    try {
      const objectPath = `/objects/${req.params.objectPath}`;
      const file = await objectStorageService.getObjectEntityFile(objectPath);
      await objectStorageService.downloadObject(file, res);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ message: "Object not found" });
      }
      console.error("Get object error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/storage-status", isAuthenticated, async (req, res) => {
    const hasPrivateDir = !!process.env.PRIVATE_OBJECT_DIR;
    const hasPublicPaths = !!process.env.PUBLIC_OBJECT_SEARCH_PATHS;
    return res.json({ 
      configured: hasPrivateDir && hasPublicPaths,
      provider: "replit-app-storage"
    });
  });

  // Public media proxy for player - avoids CORS issues with signed URLs
  // Supports Range requests for video streaming
  app.get("/api/media-proxy/:mediaId", async (req, res) => {
    try {
      const mediaId = parseInt(req.params.mediaId);
      if (isNaN(mediaId)) {
        return res.status(400).json({ message: "Invalid media ID" });
      }

      const mediaItem = await storage.getMedia(mediaId);
      if (!mediaItem || !mediaItem.objectPath) {
        return res.status(404).json({ message: "Media not found" });
      }

      // Check if this is R2 storage (no /objects/ prefix) vs Replit storage
      const isReplitStorage = mediaItem.objectPath.startsWith('/objects/');
      
      if (!isReplitStorage && isR2Configured()) {
        // For R2 files, redirect to the public URL
        const publicUrl = getPublicUrl(mediaItem.objectPath);
        return res.redirect(302, publicUrl);
      }

      // Replit Object Storage - stream the file
      const file = await objectStorageService.getObjectEntityFile(mediaItem.objectPath);
      const [metadata] = await file.getMetadata();
      const fileSize = parseInt(metadata.size as string) || 0;
      const contentType = metadata.contentType || "application/octet-stream";
      
      // Handle Range requests for video streaming
      const range = req.headers.range;
      
      if (range && contentType.startsWith("video/")) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunkSize = end - start + 1;
        
        res.status(206);
        res.set({
          "Access-Control-Allow-Origin": "*",
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunkSize.toString(),
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400",
        });
        
        const stream = file.createReadStream({ start, end });
        stream.on("error", (err) => {
          console.error("Stream error:", err);
          if (!res.headersSent) {
            res.status(500).json({ error: "Error streaming file" });
          }
        });
        stream.pipe(res);
      } else {
        // Full file download
        res.set({
          "Access-Control-Allow-Origin": "*",
          "Accept-Ranges": "bytes",
          "Content-Type": contentType,
          "Content-Length": fileSize.toString(),
          "Cache-Control": "public, max-age=86400",
        });
        
        const stream = file.createReadStream();
        stream.on("error", (err) => {
          console.error("Stream error:", err);
          if (!res.headersSent) {
            res.status(500).json({ error: "Error streaming file" });
          }
        });
        stream.pipe(res);
      }
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ message: "Media file not found" });
      }
      console.error("Media proxy error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Short APK download redirect: /d/<versionCode> → R2 URL
  app.get("/d/:versionCode", async (req, res) => {
    try {
      const versionCode = parseInt(req.params.versionCode);
      if (isNaN(versionCode)) {
        return res.status(404).send("Not found");
      }
      
      const version = await storage.getTvAppVersionByCode(versionCode);
      if (!version) {
        return res.status(404).send("Version not found");
      }
      
      return res.redirect(302, version.apkUrl);
    } catch (error) {
      console.error("APK download redirect error:", error);
      return res.status(500).send("Internal server error");
    }
  });

  app.get("/api/player-config/:token", async (req, res) => {
    const clientIp = getClientIp(req);
    
    // Rate limiting: max 60 requests per IP per minute for player polling
    if (!checkRateLimit(`player-config:${clientIp}`, 60, 60000)) {
      return res.status(429).json({ message: "Too many requests. Please try again later." });
    }
    
    try {
      const { token } = req.params;
      const screen = await storage.getScreenWithMediaByToken(token);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }

      let subscriptionExpired = false;
      if (screen.organizationId) {
        const org = await storage.getOrganization(screen.organizationId);
        if (org) {
          // Default organization (admin) is exempt from subscription requirements
          const isDefaultOrg = org.slug === 'default';
          if (!isDefaultOrg) {
            const isStripeActive = org.subscriptionStatus === 'active';
            const hasReviewCredit = org.reviewCreditExpiresAt && new Date(org.reviewCreditExpiresAt) > new Date();
            subscriptionExpired = !isStripeActive && !hasReviewCredit;
          }
        }
      }

      const timezone = process.env.APP_TIMEZONE || "Europe/London";
      const scheduleActive = isScheduleActive(screen.scheduleRules, timezone);
      
      const activePlaylist = screen.playlist.filter(mediaItem => 
        isMediaScheduleActive(mediaItem.schedules, timezone)
      );
      
      // Expand document media items into their slides
      const expandedPlaylist: typeof activePlaylist = [];
      for (const mediaItem of activePlaylist) {
        // Check if this is a document - expand to slides
        const mediaDetails = await storage.getMedia(mediaItem.id);
        if (mediaDetails?.mediaType === "document" && mediaDetails.processingStatus === "ready") {
          // Get slides for this document
          const slides = await storage.getMediaSlides(mediaItem.id);
          if (slides.length > 0) {
            // Add each slide as a separate item with the document's duration
            for (const slide of slides) {
              expandedPlaylist.push({
                ...mediaItem,
                id: slide.id,
                filenameOriginal: slide.filenameOriginal,
                objectPath: slide.objectPath,
                url: slide.url,
                mimeType: slide.mimeType,
                sizeBytes: slide.sizeBytes,
                displayDuration: mediaDetails.slideDuration || mediaItem.displayDuration,
              });
            }
          }
        } else if (!mediaDetails?.mediaType || mediaDetails.mediaType !== "document") {
          // Regular image/video - add as is
          expandedPlaylist.push(mediaItem);
        }
        // Skip documents that are not ready (pending/processing/failed)
      }
      
      // Use proxy URLs to avoid CORS issues with direct signed URLs
      // This ensures videos and images load correctly in the player
      const playlistWithProxyUrls = await Promise.all(
        expandedPlaylist.map(async (mediaItem) => {
          try {
            // Verify file exists first - handle R2 vs Replit Object Storage
            if (mediaItem.objectPath) {
              const isReplitStorage = mediaItem.objectPath.startsWith('/objects/');
              
              if (isReplitStorage) {
                // Check Replit Object Storage
                const file = await objectStorageService.getObjectEntityFile(mediaItem.objectPath);
                const [exists] = await file.exists();
                if (!exists) {
                  throw new Error("File not found in Replit storage");
                }
              } else if (isR2Configured()) {
                // For R2, check if file exists using R2 API
                const r2Exists = await objectExists(mediaItem.objectPath);
                if (!r2Exists) {
                  throw new Error("File not found in R2");
                }
              }
              
              // Use proxy URL instead of signed URL to avoid CORS
              const proxyUrl = `/api/media-proxy/${mediaItem.id}`;
              return {
                ...mediaItem,
                url: proxyUrl,
                isValid: true,
              };
            }
            return { ...mediaItem, isValid: true };
          } catch (error) {
            // File doesn't exist in storage - mark as invalid
            console.error(`Media file not found for id=${mediaItem.id}, path=${mediaItem.objectPath}`);
            return {
              ...mediaItem,
              isValid: false,
            };
          }
        })
      );
      
      // Filter out invalid media items to prevent black screens
      const validPlaylist = playlistWithProxyUrls.filter(item => item.isValid);
      
      return res.json({
        screen: {
          id: screen.id,
          name: screen.name,
          token: screen.token,
          isActive: screen.isActive,
          rotation: screen.rotation,
          kioskEnabled: screen.kioskEnabled ?? true,
          preventSleep: screen.preventSleep ?? true,
          adminPin: screen.adminPin ?? undefined,
          tickerEnabled: screen.tickerEnabled ?? false,
          tickerText: screen.tickerText ?? "",
        },
        playlist: validPlaylist,
        scheduleRules: screen.scheduleRules,
        isScheduleActive: scheduleActive,
        timezone,
        subscriptionExpired,
      });
    } catch (error) {
      console.error("Get player config error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/heartbeat/:token", async (req, res) => {
    // Rate limiting: 120 requests per IP per minute
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`heartbeat:${clientIp}`, 120, 60000)) {
      return res.status(429).json({ message: "Too many heartbeat requests." });
    }
    
    try {
      const { token } = req.params;
      const { appVersion } = req.body || {};
      const screen = await storage.getScreenByToken(token);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }

      // Update heartbeat with version if provided
      if (appVersion && typeof appVersion === "string") {
        await storage.updateScreenHeartbeatWithVersion(screen.id, appVersion);
      } else {
        await storage.updateScreenHeartbeat(screen.id);
      }
      return res.json({ success: true, timestamp: new Date().toISOString() });
    } catch (error) {
      console.error("Heartbeat error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // OFFLINE-FIRST: Device sync endpoint for Android app
  // Returns full screen config with media download URLs and checksums
  app.get("/api/device-sync/:token", async (req, res) => {
    try {
      const { token } = req.params;
      const screen = await storage.getScreenWithMediaByToken(token);
      
      if (!screen) {
        return res.status(404).json({ success: false, error: "Screen not found" });
      }

      // Get organization for subscription check
      let subscriptionValid = true;
      if (screen.organizationId) {
        const org = await storage.getOrganization(screen.organizationId);
        if (org) {
          const isDefaultOrg = org.slug === 'default';
          if (!isDefaultOrg) {
            const isStripeActive = org.subscriptionStatus === 'active';
            const hasReviewCredit = !!(org.reviewCreditExpiresAt && new Date(org.reviewCreditExpiresAt) > new Date());
            subscriptionValid = isStripeActive || hasReviewCredit;
          }
        }
      }

      // Generate config version from screen's last update
      const configVersion = screen.updatedAt ? new Date(screen.updatedAt).getTime() : Date.now();

      // Expand document media items into slides for device sync
      const expandedPlaylistForDevice: typeof screen.playlist = [];
      for (const mediaItem of screen.playlist) {
        const mediaDetails = await storage.getMedia(mediaItem.id);
        if (mediaDetails?.mediaType === "document" && mediaDetails.processingStatus === "ready") {
          const slides = await storage.getMediaSlides(mediaItem.id);
          if (slides.length > 0) {
            for (const slide of slides) {
              expandedPlaylistForDevice.push({
                ...mediaItem,
                id: slide.id,
                filenameOriginal: slide.filenameOriginal,
                objectPath: slide.objectPath,
                url: slide.url,
                mimeType: slide.mimeType,
                sizeBytes: slide.sizeBytes,
                displayDuration: mediaDetails.slideDuration || mediaItem.displayDuration,
              });
            }
          }
        } else if (!mediaDetails?.mediaType || mediaDetails.mediaType !== "document") {
          expandedPlaylistForDevice.push(mediaItem);
        }
      }

      // Build playlist with download URLs
      console.log(`[DEVICE-SYNC] Token=${token} Screen=${screen.id} PlaylistSize=${expandedPlaylistForDevice.length}`);
      const playlistWithUrls = await Promise.all(
        expandedPlaylistForDevice.map(async (mediaItem, index) => {
          let downloadUrl = "";
          let checksum: string | null = null;
          
          if (mediaItem.objectPath) {
            try {
              if (mediaItem.objectPath.startsWith("/objects/")) {
                downloadUrl = await objectStorageService.getSignedReadUrl(mediaItem.objectPath, 21600);
              } else if (isR2Configured()) {
                downloadUrl = getPublicUrl(mediaItem.objectPath);
              } else if (mediaItem.url) {
                downloadUrl = mediaItem.url;
              }
              checksum = await getMediaChecksum(mediaItem.objectPath);
              console.log(`[DEVICE-SYNC] Media ${mediaItem.id}: url=${downloadUrl.substring(0, 80)}... checksum=${checksum}`);
            } catch (err) {
              console.error(`[DEVICE-SYNC] Failed to generate download URL for media ${mediaItem.id}:`, err);
              if (mediaItem.url) {
                downloadUrl = mediaItem.url;
              }
            }
          } else if (mediaItem.url) {
            downloadUrl = mediaItem.url;
            console.log(`[DEVICE-SYNC] Media ${mediaItem.id}: using stored url=${downloadUrl.substring(0, 80)}...`);
          }

          // Determine if media has scheduling
          const isScheduled = mediaItem.schedules && mediaItem.schedules.length > 0;
          const schedule = isScheduled ? mediaItem.schedules[0] : null;
          
          // mediaSchedules.daysOfWeek is an integer array - convert to comma-separated string
          const scheduleDays = schedule?.daysOfWeek ? schedule.daysOfWeek.join(',') : null;

          return {
            mediaId: mediaItem.id,
            filenameOriginal: mediaItem.filenameOriginal,
            mimeType: mediaItem.mimeType,
            sizeBytes: mediaItem.sizeBytes || 0,
            checksum: checksum,
            downloadUrl: downloadUrl,
            orderIndex: mediaItem.orderIndex,
            displayDuration: mediaItem.displayDuration || 10,
            isScheduled: isScheduled,
            scheduleStartTime: schedule?.startTime || null,
            scheduleEndTime: schedule?.endTime || null,
            scheduleDays: scheduleDays,
          };
        })
      );

      // Build schedule rules
      const scheduleRules = screen.scheduleRules.map(rule => ({
        id: rule.id,
        name: `Rule ${rule.id}`,
        startTime: rule.startTime,
        endTime: rule.endTime,
        daysOfWeek: [rule.dayOfWeek],
        isActive: true,
      }));

      // Calculate cleanup instructions based on current playlist
      const currentMediaIds = screen.playlist.map(m => m.id);
      
      // Get app update info from environment or database
      const latestAppVersion = process.env.REPUTLY_TV_VERSION || null;
      const updateUrl = latestAppVersion ? `${process.env.APP_URL || ''}/downloads/reputly-tv.apk` : null;
      const updateMandatory = process.env.REPUTLY_TV_UPDATE_MANDATORY === 'true';

      // Check if diagnostics upload is requested (within last hour)
      const uploadDiagnostics = screen.diagnosticsRequestedAt && 
        (Date.now() - new Date(screen.diagnosticsRequestedAt).getTime()) < 60 * 60 * 1000;

      return res.json({
        success: true,
        screen: {
          id: screen.id,
          name: screen.name,
          token: screen.token,
          organizationId: screen.organizationId,
          isActive: screen.isActive && subscriptionValid,
          rotation: screen.rotation || 0,
        },
        playlist: playlistWithUrls,
        scheduleRules: scheduleRules,
        configVersion: configVersion,
        serverTime: Date.now(),
        cleanupInstructions: {
          deleteMediaIds: [], // Can be populated based on removed media
          maxStorageBytes: 2 * 1024 * 1024 * 1024, // 2GB max
          retentionDays: 30,
        },
        latestAppVersion: latestAppVersion,
        updateUrl: updateUrl,
        updateMandatory: updateMandatory,
        uploadDiagnostics: uploadDiagnostics || false,
      });
    } catch (error) {
      console.error("Device sync error:", error);
      return res.status(500).json({ success: false, error: "Internal server error" });
    }
  });

  // OFFLINE-FIRST: Device heartbeat endpoint for status reporting
  app.post("/api/device-heartbeat", async (req, res) => {
    const clientIp = getClientIp(req);
    
    // Rate limiting: max 120 requests per IP per minute for device heartbeat
    if (!checkRateLimit(`device-heartbeat:${clientIp}`, 120, 60000)) {
      return res.status(429).json({ success: false, error: "Too many requests" });
    }
    
    try {
      const { 
        screenId, 
        appVersion, 
        storageUsedBytes, 
        storageTotalBytes, 
        lastSyncAt, 
        playbackStatus, 
        currentMediaId, 
        errors 
      } = req.body;

      if (!screenId) {
        return res.status(400).json({ success: false, error: "screenId required" });
      }

      const screen = await storage.getScreenByToken(screenId);
      if (!screen) {
        return res.status(404).json({ success: false, error: "Screen not found" });
      }

      // Update heartbeat with app version tracking
      if (appVersion) {
        await storage.updateScreenHeartbeatWithVersion(screen.id, appVersion);
      } else {
        await storage.updateScreenHeartbeat(screen.id);
      }

      // Log device status for monitoring (in production, store this in analytics)
      console.log(`Device heartbeat: screen=${screenId}, version=${appVersion}, storage=${Math.round((storageUsedBytes || 0) / 1024 / 1024)}MB/${Math.round((storageTotalBytes || 0) / 1024 / 1024)}MB, status=${playbackStatus}`);

      // Check if device needs to force sync (e.g., config changed recently)
      const screenData = await storage.getScreen(screen.id);
      const configUpdatedRecently = screenData?.updatedAt && 
        (Date.now() - new Date(screenData.updatedAt).getTime()) < 5 * 60 * 1000; // 5 minutes

      return res.json({
        success: true,
        serverTime: Date.now(),
        forceSync: configUpdatedRecently || false,
        message: null,
      });
    } catch (error) {
      console.error("Device heartbeat error:", error);
      return res.status(500).json({ success: false, error: "Internal server error" });
    }
  });

  app.get("/api/screens/status", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      await storage.updateScreensOnlineStatus();
      const screens = await storage.getAllScreens(organizationId);
      return res.json(screens.map(s => ({
        id: s.id,
        name: s.name,
        isOnline: s.isOnline,
        lastHeartbeat: s.lastHeartbeat,
      })));
    } catch (error) {
      console.error("Get screens status error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // B2: Secure log ingestion endpoint for TV devices
  app.post("/api/screens/:token/logs", async (req, res) => {
    const { token } = req.params;
    
    // Rate limit: 1 request per 60 seconds per screen
    if (!checkRateLimit(`screen-logs-ingest:${token}`, 1, 60000)) {
      return res.status(429).json({ error: "Too many log uploads. Please wait before retrying." });
    }
    
    try {
      // Authenticate using screen token (NOT user session)
      const screen = await storage.getScreenByToken(token);
      if (!screen) {
        return res.status(404).json({ error: "Invalid screen token" });
      }

      const { logs } = req.body;
      
      if (!Array.isArray(logs)) {
        return res.status(400).json({ error: "logs must be an array" });
      }

      // Limit batch size to 200
      const logsToProcess = logs.slice(0, 200);
      const now = Date.now();
      const oneHourFromNow = now + 60 * 60 * 1000;
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

      const validLogs: any[] = [];
      
      for (const log of logsToProcess) {
        // Validate timestamp
        const timestamp = log.timestamp ? new Date(log.timestamp).getTime() : now;
        if (timestamp > oneHourFromNow || timestamp < thirtyDaysAgo) {
          continue; // Skip invalid timestamps
        }

        // Sanitize payload to drop sensitive fields
        const sanitizedPayload = sanitizeLogPayload(log.payload);

        validLogs.push({
          screenId: screen.id,
          organizationId: screen.organizationId,
          deviceId: screen.deviceId || log.deviceId || null,
          timestamp: new Date(timestamp),
          level: log.level || "INFO",
          eventType: log.eventType || "APP_STARTED",
          appVersion: log.appVersion || screen.appVersion || null,
          deviceModel: log.deviceModel || screen.deviceModel || null,
          androidVersion: log.androidVersion || screen.androidVersion || null,
          payload: sanitizedPayload,
        });
      }

      if (validLogs.length > 0) {
        await storage.createScreenLogs(validLogs);
      }

      // Clear diagnostics request after successful upload
      if (screen.diagnosticsRequestedAt) {
        await storage.clearScreenDiagnosticsRequest(screen.id);
      }

      return res.json({ success: true, accepted: validLogs.length });
    } catch (error) {
      console.error("Screen logs ingestion error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // B3: Admin diagnostics summary endpoint
  app.get("/api/admin/screens/:id/diagnostics", isAuthenticated, isAdmin, async (req, res) => {
    const clientIp = getClientIp(req);
    
    // Rate limit: 60 requests per minute per IP
    if (!checkRateLimit(`admin-diagnostics:${clientIp}`, 60, 60000)) {
      return res.status(429).json({ error: "Too many requests" });
    }
    
    try {
      const screenId = parseInt(req.params.id);
      const screen = await storage.getScreen(screenId);
      
      if (!screen) {
        return res.status(404).json({ error: "Screen not found" });
      }

      // Verify screen belongs to user's org (unless super admin)
      if (req.session.organizationId && screen.organizationId !== req.session.organizationId) {
        return res.status(403).json({ error: "Access denied" });
      }

      const recentErrors = await storage.getRecentScreenErrors(screenId, 10);
      const healthStatus = computeScreenHealthStatus(screen, recentErrors);

      return res.json({
        screen: {
          id: screen.id,
          name: screen.name,
          token: screen.token,
          isOnline: screen.isOnline,
          isPaired: screen.isPaired,
        },
        lastHeartbeat: screen.lastHeartbeat,
        appVersion: screen.appVersion,
        deviceModel: screen.deviceModel,
        androidVersion: screen.androidVersion,
        lastPlaybackSnapshot: screen.lastPlaybackSnapshot,
        lastPlaybackSnapshotAt: screen.lastPlaybackSnapshotAt,
        diagnosticsRequestedAt: screen.diagnosticsRequestedAt,
        recentErrors: recentErrors,
        healthStatus: healthStatus,
      });
    } catch (error) {
      console.error("Get diagnostics error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // B3: Admin logs retrieval endpoint
  app.get("/api/admin/screens/:id/logs", isAuthenticated, isAdmin, async (req, res) => {
    const clientIp = getClientIp(req);
    
    // Rate limit: 60 requests per minute per IP
    if (!checkRateLimit(`admin-diagnostics:${clientIp}`, 60, 60000)) {
      return res.status(429).json({ error: "Too many requests" });
    }
    
    try {
      const screenId = parseInt(req.params.id);
      const screen = await storage.getScreen(screenId);
      
      if (!screen) {
        return res.status(404).json({ error: "Screen not found" });
      }

      // Verify screen belongs to user's org (unless super admin)
      if (req.session.organizationId && screen.organizationId !== req.session.organizationId) {
        return res.status(403).json({ error: "Access denied" });
      }

      const { since, limit, level, eventType } = req.query;
      
      const options: { limit?: number; since?: Date; level?: string; eventType?: string } = {};
      
      if (limit) {
        options.limit = Math.min(parseInt(limit as string) || 100, 200);
      }
      if (since) {
        options.since = new Date(since as string);
      }
      if (level) {
        options.level = level as string;
      }
      if (eventType) {
        options.eventType = eventType as string;
      }

      const logs = await storage.getScreenLogs(screenId, options);
      return res.json(logs);
    } catch (error) {
      console.error("Get screen logs error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // B3: Request diagnostics upload from TV device
  app.post("/api/admin/screens/:id/request-diagnostics-upload", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const screen = await storage.getScreen(screenId);
      
      if (!screen) {
        return res.status(404).json({ error: "Screen not found" });
      }

      // Verify screen belongs to user's org (unless super admin)
      if (req.session.organizationId && screen.organizationId !== req.session.organizationId) {
        return res.status(403).json({ error: "Access denied" });
      }

      await storage.updateScreenDiagnosticsRequested(screenId);
      
      return res.json({ success: true, message: "Diagnostics upload requested. TV will upload logs on next sync." });
    } catch (error) {
      console.error("Request diagnostics error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // Clear diagnostics request (called by TV after upload)
  app.post("/api/screens/:token/clear-diagnostics-request", async (req, res) => {
    try {
      const { token } = req.params;
      const screen = await storage.getScreenByToken(token);
      
      if (!screen) {
        return res.status(404).json({ error: "Invalid screen token" });
      }

      await storage.clearScreenDiagnosticsRequest(screen.id);
      return res.json({ success: true });
    } catch (error) {
      console.error("Clear diagnostics request error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/analytics/summary", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId || undefined;
      const summary = await storage.getAnalyticsSummary(organizationId);
      return res.json(summary);
    } catch (error) {
      console.error("Get analytics summary error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/analytics/playback-events", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId || undefined;
      const { since } = req.query;
      const sinceDate = since ? new Date(since as string) : undefined;
      const events = await storage.getPlaybackEvents(organizationId, sinceDate);
      return res.json(events);
    } catch (error) {
      console.error("Get playback events error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/analytics/playback", async (req, res) => {
    try {
      const playbackSchema = z.object({
        screenToken: z.string(),
        mediaId: z.number().optional(),
        eventType: z.enum(["start", "complete", "skip"]),
        durationSeconds: z.number().optional(),
      });
      
      const data = playbackSchema.parse(req.body);
      const screen = await storage.getScreenByToken(data.screenToken);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }

      const event = await storage.createPlaybackEvent({
        screenId: screen.id,
        mediaId: data.mediaId || null,
        eventType: data.eventType,
        durationSeconds: data.durationSeconds || null,
        organizationId: screen.organizationId,
      });
      
      return res.status(201).json(event);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Create playback event error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/analytics/screen-status-events", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId || undefined;
      const { since } = req.query;
      const sinceDate = since ? new Date(since as string) : undefined;
      const events = await storage.getScreenStatusEvents(organizationId, sinceDate);
      return res.json(events);
    } catch (error) {
      console.error("Get screen status events error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/organizations", isAdmin, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      if (organizationId) {
        const org = await storage.getOrganization(organizationId);
        return res.json(org ? [org] : []);
      }
      const allOrgs = await storage.getAllOrganizations();
      return res.json(allOrgs);
    } catch (error) {
      console.error("Get organizations error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/organizations/current", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      if (!organizationId) {
        return res.status(404).json({ message: "No organization assigned" });
      }
      const org = await storage.getOrganization(organizationId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }
      return res.json(org);
    } catch (error) {
      console.error("Get current organization error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/organizations", isAdmin, async (req, res) => {
    try {
      if (req.session.organizationId) {
        return res.status(403).json({ message: "Only super-admins can create organizations" });
      }
      
      const createOrgSchema = z.object({
        name: z.string().min(1, "Name is required"),
        slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
      });
      
      const data = createOrgSchema.parse(req.body);
      
      const existing = await storage.getOrganizationBySlug(data.slug);
      if (existing) {
        return res.status(400).json({ message: "Organization with this slug already exists" });
      }
      
      const org = await storage.createOrganization(data);
      return res.status(201).json(org);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Create organization error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/organizations/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      if (organizationId && organizationId !== id) {
        return res.status(403).json({ message: "Cannot modify other organizations" });
      }
      
      const updateOrgSchema = z.object({
        name: z.string().min(1).optional(),
        slug: z.string().min(1).regex(/^[a-z0-9-]+$/).optional(),
      });
      
      const data = updateOrgSchema.parse(req.body);
      
      if (data.slug) {
        const existing = await storage.getOrganizationBySlug(data.slug);
        if (existing && existing.id !== id) {
          return res.status(400).json({ message: "Organization with this slug already exists" });
        }
      }
      
      const updated = await storage.updateOrganization(id, data);
      if (!updated) {
        return res.status(404).json({ message: "Organization not found" });
      }
      
      return res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Update organization error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/organizations/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const organizationId = req.session.organizationId;
      
      if (organizationId) {
        return res.status(403).json({ message: "Only super-admins can delete organizations" });
      }
      
      const org = await storage.getOrganization(id);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }
      
      if (org.slug === "default") {
        return res.status(400).json({ message: "Cannot delete the default organization" });
      }
      
      await storage.deleteOrganization(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete organization error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Reputly TV APK info endpoint
  app.get("/api/reputly-tv/info", isAuthenticated, async (req, res) => {
    try {
      // Check if APK exists in object storage
      try {
        const file = await objectStorageService.getObjectEntityFile(APK_OBJECT_PATH);
        const [metadata] = await file.getMetadata();
        
        // Get checksum from metadata if available
        const sha256 = metadata.metadata?.sha256 || "";
        
        return res.json({
          name: "Exibit TV",
          version: "1.0.0",
          versionCode: 1,
          filename: "reputly-tv.apk",
          size: Number(metadata.size) || 0,
          sha256,
          downloadUrl: "/api/reputly-tv/download",
          available: true,
        });
      } catch (err) {
        // APK not found in object storage
        return res.json({
          name: "Exibit TV",
          version: "1.0.0",
          versionCode: 1,
          filename: "reputly-tv.apk",
          size: 0,
          sha256: "",
          downloadUrl: "/api/reputly-tv/download",
          available: false,
        });
      }
    } catch (error) {
      console.error("Get APK info error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });
  
  // APK download endpoint (serves from object storage)
  app.get("/api/reputly-tv/download", async (req, res) => {
    try {
      const file = await objectStorageService.getObjectEntityFile(APK_OBJECT_PATH);
      res.setHeader("Content-Disposition", "attachment; filename=reputly-tv.apk");
      await objectStorageService.downloadObject(file, res, 86400);
    } catch (error) {
      console.error("APK download error:", error);
      return res.status(404).json({ error: "APK not found" });
    }
  });

  // APK upload endpoint (admin only) - uploads to object storage
  app.post("/api/upload-apk", isAdmin, (req, res, next) => {
    apkUpload.single("apk")(req, res, (err: any) => {
      if (err) {
        console.error("APK multer error:", err);
        return res.status(400).json({ 
          success: false, 
          error: err.message || "File upload error" 
        });
      }
      next();
    });
  }, async (req, res) => {
    try {
      console.log("APK upload started, file:", req.file ? `${req.file.originalname} (${req.file.size} bytes)` : "none");
      
      if (!req.file) {
        console.error("APK upload: No file in request");
        return res.status(400).json({ success: false, error: "No APK file uploaded" });
      }
      
      // Calculate SHA256 checksum
      const crypto = await import("crypto");
      const sha256 = crypto.createHash("sha256").update(req.file.buffer).digest("hex");
      console.log(`APK checksum calculated: ${sha256.substring(0, 16)}...`);
      
      // Upload to object storage
      console.log(`Uploading APK to object storage: ${APK_OBJECT_PATH}`);
      await objectStorageService.uploadBuffer(
        APK_OBJECT_PATH, 
        req.file.buffer, 
        "application/vnd.android.package-archive"
      );
      
      console.log(`APK uploaded successfully: ${APK_OBJECT_PATH}, size: ${req.file.size}, sha256: ${sha256}`);
      
      return res.json({
        success: true,
        url: "/api/reputly-tv/download",
        filename: req.file.originalname,
        size: req.file.size,
        sha256,
      });
    } catch (error: any) {
      console.error("APK upload error:", error?.message || error);
      console.error("APK upload error stack:", error?.stack);
      return res.status(500).json({ 
        success: false, 
        error: error?.message || "Upload failed" 
      });
    }
  });

  // APK delete endpoint (admin only) - deletes from object storage
  app.delete("/api/reputly-tv/delete", isAdmin, async (req, res) => {
    try {
      await objectStorageService.deleteObject(APK_OBJECT_PATH);
      console.log(`APK deleted from object storage: ${APK_OBJECT_PATH}`);
      
      return res.json({
        success: true,
        message: "APK deleted successfully",
      });
    } catch (error) {
      console.error("APK delete error:", error);
      return res.status(500).json({ success: false, error: "Delete failed" });
    }
  });

  // Public endpoint for Android app to check for updates (no auth required)
  app.get("/api/app-version", async (req, res) => {
    try {
      const latest = await storage.getLatestAppVersion();
      
      // Build the base URL for the APK download
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.headers.host || 'tv.exibit.ai';
      const baseUrl = `${protocol}://${host}`;
      
      if (!latest) {
        // Return default version if none configured
        return res.json({
          latestVersionCode: 1,
          latestVersionName: "1.0.0",
          apkUrl: `${baseUrl}/api/reputly-tv/download`,
          forceUpdate: false,
          releaseNotes: null,
        });
      }
      
      return res.json({
        latestVersionCode: latest.versionCode,
        latestVersionName: latest.versionName,
        apkUrl: latest.apkUrl,
        forceUpdate: latest.forceUpdate,
        releaseNotes: latest.releaseNotes,
      });
    } catch (error) {
      console.error("Get app version error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin endpoints for managing app versions
  // Get audit logs for dashboard
  app.get("/api/audit-logs", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
      const logs = await storage.getAuditLogs(req.session.organizationId!, limit);
      return res.json(logs);
    } catch (error) {
      console.error("Get audit logs error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/admin/app-versions", isAdmin, async (_req, res) => {
    try {
      const versions = await storage.getAllAppVersions();
      return res.json(versions);
    } catch (error) {
      console.error("Get app versions error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/admin/app-versions", isAdmin, async (req, res) => {
    try {
      const { versionCode, versionName, apkUrl, forceUpdate, releaseNotes, isActive } = req.body;
      
      if (!versionCode || !versionName || !apkUrl) {
        return res.status(400).json({ message: "Version code, version name, and APK URL are required" });
      }
      
      const version = await storage.createAppVersion({
        versionCode,
        versionName,
        apkUrl,
        forceUpdate: forceUpdate || false,
        releaseNotes: releaseNotes || null,
        isActive: isActive !== false,
      });
      
      return res.status(201).json(version);
    } catch (error) {
      console.error("Create app version error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/admin/app-versions/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updates = req.body;
      
      const version = await storage.updateAppVersion(id, updates);
      if (!version) {
        return res.status(404).json({ message: "Version not found" });
      }
      
      return res.json(version);
    } catch (error) {
      console.error("Update app version error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/admin/app-versions/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteAppVersion(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete app version error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/stripe/publishable-key", async (_req, res) => {
    try {
      const key = await stripeService.getPublishableKey();
      res.json({ publishableKey: key });
    } catch (error) {
      console.error("Get publishable key error:", error);
      res.status(500).json({ message: "Failed to get Stripe key" });
    }
  });

  app.get("/api/subscription/products", async (_req, res) => {
    try {
      const { getStripeMode } = await import('./stripeClient');
      const stripeMode = getStripeMode();
      
      // Resolve price IDs with fallback chain for backward compatibility
      // Test mode: STRIPE_TEST_* -> STRIPE_CMS_* -> STRIPE_* (legacy)
      // Live mode: STRIPE_LIVE_* only (no fallback to prevent mismatch)
      let monthlyPriceId: string | undefined;
      let annualPriceId: string | undefined;
      const monthlyAmount = 999; // $9.99
      const annualAmount = 9000; // $90.00
      
      // Track which env vars exist for logging
      const envVarStatus: Record<string, boolean> = {};
      
      if (stripeMode === 'live') {
        // Live mode: strict, no fallback
        monthlyPriceId = process.env.STRIPE_LIVE_MONTHLY_PRICE_ID;
        annualPriceId = process.env.STRIPE_LIVE_ANNUAL_PRICE_ID;
        envVarStatus['STRIPE_LIVE_MONTHLY_PRICE_ID'] = !!process.env.STRIPE_LIVE_MONTHLY_PRICE_ID;
        envVarStatus['STRIPE_LIVE_ANNUAL_PRICE_ID'] = !!process.env.STRIPE_LIVE_ANNUAL_PRICE_ID;
      } else {
        // Test mode: fallback chain for backward compatibility
        monthlyPriceId = process.env.STRIPE_TEST_MONTHLY_PRICE_ID 
          || process.env.STRIPE_CMS_MONTHLY_PRICE_ID 
          || process.env.STRIPE_MONTHLY_PRICE_ID;
        annualPriceId = process.env.STRIPE_TEST_ANNUAL_PRICE_ID 
          || process.env.STRIPE_CMS_ANNUAL_PRICE_ID 
          || process.env.STRIPE_YEARLY_PRICE_ID;
        
        envVarStatus['STRIPE_TEST_MONTHLY_PRICE_ID'] = !!process.env.STRIPE_TEST_MONTHLY_PRICE_ID;
        envVarStatus['STRIPE_CMS_MONTHLY_PRICE_ID'] = !!process.env.STRIPE_CMS_MONTHLY_PRICE_ID;
        envVarStatus['STRIPE_MONTHLY_PRICE_ID'] = !!process.env.STRIPE_MONTHLY_PRICE_ID;
        envVarStatus['STRIPE_TEST_ANNUAL_PRICE_ID'] = !!process.env.STRIPE_TEST_ANNUAL_PRICE_ID;
        envVarStatus['STRIPE_CMS_ANNUAL_PRICE_ID'] = !!process.env.STRIPE_CMS_ANNUAL_PRICE_ID;
        envVarStatus['STRIPE_YEARLY_PRICE_ID'] = !!process.env.STRIPE_YEARLY_PRICE_ID;
      }
      
      console.log("SUBSCRIPTION_PRODUCTS_ENDPOINT", {
        stripeMode,
        monthlyPriceIdResolved: !!monthlyPriceId,
        annualPriceIdResolved: !!annualPriceId,
        monthlyPriceIdPrefix: monthlyPriceId?.substring(0, 10),
        annualPriceIdPrefix: annualPriceId?.substring(0, 10),
        envVarStatus,
      });
      
      // If missing required price IDs, return structured error response (not 500)
      if (!monthlyPriceId || !annualPriceId) {
        const missing: string[] = [];
        if (stripeMode === 'live') {
          if (!monthlyPriceId) missing.push('STRIPE_LIVE_MONTHLY_PRICE_ID');
          if (!annualPriceId) missing.push('STRIPE_LIVE_ANNUAL_PRICE_ID');
        } else {
          if (!monthlyPriceId) missing.push('STRIPE_TEST_MONTHLY_PRICE_ID (or STRIPE_CMS_MONTHLY_PRICE_ID, STRIPE_MONTHLY_PRICE_ID)');
          if (!annualPriceId) missing.push('STRIPE_TEST_ANNUAL_PRICE_ID (or STRIPE_CMS_ANNUAL_PRICE_ID, STRIPE_YEARLY_PRICE_ID)');
        }
        
        console.warn("SUBSCRIPTION_PRODUCTS_MISSING_ENV", {
          stripeMode,
          missing,
        });
        
        return res.json({
          ok: false,
          reason: "missing_env",
          missing,
          mode: stripeMode,
          products: [],
        });
      }
      
      // Return product with prices from env vars
      const products = [{
        id: process.env.STRIPE_CMS_MONTHLY_PRODUCT_ID || "cms_subscription",
        name: "Screen Subscription",
        description: "Monthly subscription per digital signage screen",
        active: true,
        prices: [
          {
            id: monthlyPriceId,
            unit_amount: monthlyAmount,
            currency: "usd",
            recurring: { interval: "month" },
            active: true
          },
          {
            id: annualPriceId,
            unit_amount: annualAmount,
            currency: "usd",
            recurring: { interval: "year" },
            active: true
          }
        ]
      }];
      
      res.json({ ok: true, products });
    } catch (error) {
      console.error("Get products error:", error);
      res.status(500).json({ ok: false, reason: "server_error", message: "Failed to get products", products: [] });
    }
  });

  app.get("/api/subscription/status", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      let subscription = null;
      if (org.stripeSubscriptionId) {
        subscription = await stripeService.getSubscription(org.stripeSubscriptionId);
      }

      res.json({
        status: org.subscriptionStatus || "inactive",
        screenLimit: org.screenLimit || 0,
        stripeCustomerId: org.stripeCustomerId,
        stripeSubscriptionId: org.stripeSubscriptionId,
        subscription,
      });
    } catch (error) {
      console.error("Get subscription status error:", error);
      res.status(500).json({ message: "Failed to get subscription status" });
    }
  });

  app.post("/api/subscription/checkout", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const userEmail = req.session.userEmail;
      const userId = req.session.userId;

      if (!organizationId || !userEmail || !userId) {
        return res.status(400).json({ message: "Missing session data" });
      }

      const { priceId, quantity = 1 } = req.body;
      if (!priceId) {
        return res.status(400).json({ message: "Price ID is required" });
      }

      const { getStripeMode } = await import('./stripeClient');
      const stripeMode = getStripeMode();
      
      // Validate priceId is in the allowed set for current stripeMode
      // Use same fallback logic as /api/subscription/products endpoint
      let allowedPriceIds: string[];
      if (stripeMode === 'live') {
        allowedPriceIds = [
          process.env.STRIPE_LIVE_MONTHLY_PRICE_ID,
          process.env.STRIPE_LIVE_ANNUAL_PRICE_ID,
        ].filter(Boolean) as string[];
      } else {
        // Test mode: use fallback chain for backward compatibility
        const testMonthlyId = process.env.STRIPE_TEST_MONTHLY_PRICE_ID 
          || process.env.STRIPE_CMS_MONTHLY_PRICE_ID 
          || process.env.STRIPE_MONTHLY_PRICE_ID;
        const testAnnualId = process.env.STRIPE_TEST_ANNUAL_PRICE_ID 
          || process.env.STRIPE_CMS_ANNUAL_PRICE_ID 
          || process.env.STRIPE_YEARLY_PRICE_ID;
        allowedPriceIds = [testMonthlyId, testAnnualId].filter(Boolean) as string[];
      }
      
      if (!allowedPriceIds.includes(priceId)) {
        console.error("STRIPE_CHECKOUT_INVALID_PRICE", {
          stripeMode,
          priceId,
          allowedPriceIds: allowedPriceIds.map(id => id?.substring(0, 15)),
        });
        return res.status(400).json({ 
          message: `Invalid price ID for ${stripeMode} mode. Ensure you're using the correct pricing.`,
          stripeMode,
        });
      }
      
      console.log("STRIPE_CHECKOUT_DEBUG_START", {
        stripeMode,
        env: process.env.NODE_ENV,
        domain: req.headers.origin,
        priceId,
        priceIdPrefix: priceId?.substring(0, 15),
        quantity,
        organizationId,
        userEmail,
        replitDomains: process.env.REPLIT_DOMAINS?.slice(0, 50),
      });

      const org = await storage.getOrganization(organizationId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      const customer = await stripeService.getOrCreateCustomer(
        userEmail,
        org.name,
        organizationId
      );

      console.log("STRIPE_CHECKOUT_CUSTOMER", {
        customerId: customer.id,
        orgName: org.name,
      });

      // Use custom domain if available, otherwise fall back to REPLIT_DOMAINS
      const domain = process.env.CUSTOM_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0];
      const baseUrl = `https://${domain}`;
      console.log("STRIPE_CHECKOUT_URLS", {
        baseUrl,
        customDomain: process.env.CUSTOM_DOMAIN,
        successUrl: `${baseUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${baseUrl}/subscription/cancel`,
      });

      console.log("STRIPE_CHECKOUT_ENVIRONMENT", {
        stripeMode,
        replitDeployment: process.env.REPLIT_DEPLOYMENT,
      });

      const session = await stripeService.createCheckoutSession(
        customer.id as string,
        priceId,
        quantity,
        `${baseUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}`,
        `${baseUrl}/subscription/cancel`,
        organizationId
      );

      console.log("STRIPE_CHECKOUT_CREATED", {
        sessionId: session.id,
        url: session.url?.slice(0, 80),
      });

      res.json({ url: session.url });
    } catch (error: any) {
      const { getStripeMode } = await import('./stripeClient');
      const stripeMode = getStripeMode();
      console.error("STRIPE_CHECKOUT_ERROR", {
        stripeMode,
        message: error?.message,
        type: error?.type,
        code: error?.code,
        param: error?.param,
        statusCode: error?.statusCode,
        raw: error?.raw?.message,
        stack: error?.stack?.substring(0, 500),
      });
      
      // Determine if this is a Stripe-specific error
      const isStripeError = error?.type?.startsWith('Stripe') || error?.statusCode;
      const statusCode = error?.statusCode || 500;
      
      res.status(statusCode).json({ 
        message: isStripeError 
          ? `Stripe error: ${error?.message}` 
          : "Failed to create checkout session",
        stripeMessage: error?.message,
        stripeCode: error?.code,
        stripeType: error?.type,
        stripeMode,
      });
    }
  });

  // TV Stick one-time purchase checkout (public endpoint - no auth required)
  app.post("/api/checkout/tv-stick", async (req, res) => {
    try {
      const { email, quantity = 1 } = req.body;
      
      if (!email || typeof email !== 'string') {
        return res.status(400).json({ message: "Email is required" });
      }
      
      const qty = Math.min(Math.max(1, parseInt(quantity) || 1), 10);
      
      // Volume pricing: $79 (1), $69 (2), $49 (3), $47 (4), $45 (5+)
      let unitPrice: number;
      if (qty >= 5) unitPrice = 4500;
      else if (qty === 4) unitPrice = 4700;
      else if (qty === 3) unitPrice = 4900;
      else if (qty === 2) unitPrice = 6900;
      else unitPrice = 7900;
      
      const domain = process.env.CUSTOM_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0];
      const baseUrl = `https://${domain}`;
      
      const session = await stripeService.createOneTimeCheckoutSession({
        customerEmail: email.toLowerCase().trim(),
        productName: 'Exibit TV Stick',
        unitAmount: unitPrice,
        quantity: qty,
        successUrl: `${baseUrl}/app/order-success?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${baseUrl}/#pricing`,
        metadata: {
          productType: 'tv_stick',
          quantity: qty.toString(),
          unitPriceCents: unitPrice.toString(),
        },
        shippingAddressCollection: true,
      });
      
      // Create order record
      await storage.createOrder({
        email: email.toLowerCase().trim(),
        stripeSessionId: session.id,
        productType: 'tv_stick',
        quantity: qty,
        unitPriceCents: unitPrice,
        totalCents: unitPrice * qty,
        status: 'pending',
      });
      
      res.json({ url: session.url, sessionId: session.id });
    } catch (error: any) {
      console.error("TV_STICK_CHECKOUT_ERROR", error);
      res.status(500).json({ 
        message: "Failed to create checkout session",
        error: error?.message,
      });
    }
  });

  // Get order status by session ID (for order success page)
  app.get("/api/orders/session/:sessionId", async (req, res) => {
    try {
      const { sessionId } = req.params;
      const order = await storage.getOrderByStripeSessionId(sessionId);
      
      if (!order) {
        return res.status(404).json({ message: "Order not found" });
      }
      
      // If order is still pending, try to update status from Stripe
      if (order.status === 'pending') {
        const checkoutSession = await stripeService.retrieveCheckoutSession(sessionId);
        
        if (checkoutSession.payment_status === 'paid') {
          const shipping = checkoutSession.shipping_details;
          await storage.updateOrder(order.id, {
            status: 'paid',
            shippingName: shipping?.name || null,
            shippingAddressLine1: shipping?.address?.line1 || null,
            shippingAddressLine2: shipping?.address?.line2 || null,
            shippingCity: shipping?.address?.city || null,
            shippingState: shipping?.address?.state || null,
            shippingPostalCode: shipping?.address?.postal_code || null,
            shippingCountry: shipping?.address?.country || null,
          });
          
          const updatedOrder = await storage.getOrderById(order.id);
          return res.json(updatedOrder);
        }
      }
      
      res.json(order);
    } catch (error: any) {
      console.error("Get order by session error:", error);
      res.status(500).json({ message: "Failed to get order" });
    }
  });

  app.post("/api/subscription/portal", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org?.stripeCustomerId) {
        return res.status(400).json({ message: "No Stripe customer found" });
      }

      const domain = process.env.CUSTOM_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0];
      const baseUrl = `https://${domain}`;
      const session = await stripeService.createCustomerPortalSession(
        org.stripeCustomerId,
        `${baseUrl}/dashboard`
      );

      res.json({ url: session.url });
    } catch (error) {
      console.error("Create portal session error:", error);
      res.status(500).json({ message: "Failed to create portal session" });
    }
  });

  // Add screen to subscription (increment quantity) - only customers/admins can modify billing
  app.post("/api/subscription/add-screen", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org?.stripeSubscriptionId) {
        return res.status(400).json({ message: "No active subscription found" });
      }

      // Get current screen limit and increment by 1
      const currentLimit = org.screenLimit || 1;
      const newLimit = currentLimit + 1;

      // Update Stripe subscription quantity
      await stripeService.updateSubscriptionQuantity(org.stripeSubscriptionId, newLimit);

      // Update local database
      await storage.updateOrganization(organizationId, {
        screenLimit: newLimit,
      });

      res.json({ 
        success: true, 
        screenLimit: newLimit,
        message: `Screen added! You now have ${newLimit} screen${newLimit > 1 ? 's' : ''}.`
      });
    } catch (error: any) {
      console.error("Add screen error:", error?.message || error);
      res.status(500).json({ message: "Failed to add screen", error: error?.message });
    }
  });

  // Switch billing interval (monthly to annual or vice versa) - only customers/admins can modify billing
  app.post("/api/subscription/switch-billing", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const { newPriceId } = req.body;
      
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      if (!newPriceId) {
        return res.status(400).json({ message: "New price ID is required" });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org?.stripeSubscriptionId) {
        return res.status(400).json({ message: "No active subscription found" });
      }

      const { getUncachableStripeClient } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      
      // Get current subscription
      const subscription = await stripe.subscriptions.retrieve(org.stripeSubscriptionId);
      const currentQuantity = subscription.items.data[0]?.quantity || 1;

      // Update subscription with new price
      await stripe.subscriptions.update(org.stripeSubscriptionId, {
        items: [{
          id: subscription.items.data[0].id,
          price: newPriceId,
          quantity: currentQuantity,
        }],
        proration_behavior: 'create_prorations',
      });

      res.json({ 
        success: true, 
        message: "Billing interval updated successfully"
      });
    } catch (error: any) {
      console.error("Switch billing error:", error?.message || error);
      res.status(500).json({ message: "Failed to switch billing", error: error?.message });
    }
  });

  // Unified subscription update endpoint - handles add/reduce screens and billing changes
  app.post("/api/subscription/update", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const { targetQuantity, newPriceId, screensToDelete } = req.body;
      
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      if (targetQuantity !== undefined && (typeof targetQuantity !== "number" || targetQuantity < 1 || targetQuantity > 50)) {
        return res.status(400).json({ message: "Invalid target quantity. Must be between 1 and 50." });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org?.stripeSubscriptionId) {
        return res.status(400).json({ message: "No active subscription found" });
      }

      // Get screens in use
      const screens = await storage.getAllScreens(organizationId);
      let screensInUse = screens.length;

      // If screensToDelete is provided, delete those screens first
      if (screensToDelete && Array.isArray(screensToDelete) && screensToDelete.length > 0) {
        // Validate that all screens belong to this organization
        const orgScreenIds = new Set(screens.map(s => s.id));
        const invalidScreens = screensToDelete.filter((id: number) => !orgScreenIds.has(id));
        if (invalidScreens.length > 0) {
          return res.status(400).json({ message: "Some screens do not belong to your organization" });
        }

        // Validate that screensToDelete count matches the reduction delta
        const currentQuantity = org.screenLimit || 1;
        if (targetQuantity !== undefined && targetQuantity < currentQuantity) {
          const expectedDeletionCount = screensInUse - targetQuantity;
          if (screensToDelete.length !== expectedDeletionCount) {
            return res.status(400).json({ 
              message: `Expected to delete ${expectedDeletionCount} screen(s), but ${screensToDelete.length} selected.` 
            });
          }
        }

        // Delete the selected screens
        for (const screenId of screensToDelete) {
          await storage.deleteScreen(screenId);
        }
        
        // Update screensInUse count after deletion
        screensInUse = screensInUse - screensToDelete.length;
      }

      // Validate that after deletion, targetQuantity is still >= screensInUse
      if (targetQuantity !== undefined && targetQuantity < screensInUse) {
        return res.status(400).json({ 
          message: `Cannot reduce below ${screensInUse} screens. You currently have ${screensInUse} screen${screensInUse > 1 ? 's' : ''} in use.` 
        });
      }

      const { getUncachableStripeClient } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      
      // Get current subscription
      const subscription = await stripe.subscriptions.retrieve(org.stripeSubscriptionId);
      const currentQuantity = subscription.items.data[0]?.quantity || 1;
      const newQuantity = targetQuantity ?? currentQuantity;
      const delta = newQuantity - currentQuantity;

      // Build update params
      const updateParams: any = {
        proration_behavior: 'create_prorations',
      };

      if (newPriceId && targetQuantity !== undefined) {
        // Both quantity and billing interval change
        updateParams.items = [{
          id: subscription.items.data[0].id,
          price: newPriceId,
          quantity: newQuantity,
        }];
      } else if (newPriceId) {
        // Billing interval change only
        updateParams.items = [{
          id: subscription.items.data[0].id,
          price: newPriceId,
          quantity: currentQuantity,
        }];
      } else if (targetQuantity !== undefined) {
        // Quantity change only
        updateParams.items = [{
          id: subscription.items.data[0].id,
          quantity: newQuantity,
        }];
      } else {
        return res.status(400).json({ message: "No changes specified" });
      }

      // Update subscription
      await stripe.subscriptions.update(org.stripeSubscriptionId, updateParams);

      // Update local database
      await storage.updateOrganization(organizationId, {
        screenLimit: newQuantity,
      });

      // Build response message
      let message = "Your subscription has been updated.";
      if (delta > 0) {
        message = `${delta} screen${delta > 1 ? 's' : ''} added. You now have ${newQuantity} screen${newQuantity > 1 ? 's' : ''}.`;
      } else if (delta < 0) {
        message = `${Math.abs(delta)} screen${Math.abs(delta) > 1 ? 's' : ''} removed. You now have ${newQuantity} screen${newQuantity > 1 ? 's' : ''}.`;
      } else if (newPriceId) {
        message = `Billing updated. You have ${newQuantity} screen${newQuantity > 1 ? 's' : ''}.`;
      }

      res.json({ 
        success: true, 
        screenLimit: newQuantity,
        previousLimit: currentQuantity,
        delta,
        message
      });
    } catch (error: any) {
      console.error("Update subscription error:", error?.message || error);
      res.status(500).json({ message: "Failed to update subscription", error: error?.message });
    }
  });

  // Legacy endpoint - includes same validation as unified endpoint
  app.post("/api/subscription/add-screens", canManageContent, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      const { quantity, newPriceId } = req.body;
      
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      const org = await storage.getOrganization(organizationId);
      if (!org?.stripeSubscriptionId) {
        return res.status(400).json({ message: "No active subscription found" });
      }

      // Convert quantity delta to target quantity
      const currentLimit = org.screenLimit || 1;
      const targetQuantity = currentLimit + (quantity || 0);

      // Validate target quantity range
      if (targetQuantity < 1 || targetQuantity > 50) {
        return res.status(400).json({ message: "Invalid target quantity. Must be between 1 and 50." });
      }

      // Validate against screens in use (same as unified endpoint)
      const screens = await storage.getAllScreens(organizationId);
      const screensInUse = screens.length;
      if (targetQuantity < screensInUse) {
        return res.status(400).json({ 
          message: `Cannot reduce below ${screensInUse} screens. You currently have ${screensInUse} screen${screensInUse > 1 ? 's' : ''} in use.` 
        });
      }

      const { getUncachableStripeClient } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      
      const subscription = await stripe.subscriptions.retrieve(org.stripeSubscriptionId);
      
      const updateParams: any = {
        proration_behavior: 'create_prorations',
        items: [{
          id: subscription.items.data[0].id,
          quantity: targetQuantity,
          ...(newPriceId ? { price: newPriceId } : {}),
        }],
      };

      await stripe.subscriptions.update(org.stripeSubscriptionId, updateParams);

      await storage.updateOrganization(organizationId, {
        screenLimit: targetQuantity,
      });

      res.json({ 
        success: true, 
        screenLimit: targetQuantity,
        screensAdded: quantity,
        message: `Your subscription has been updated. You now have ${targetQuantity} screen${targetQuantity > 1 ? 's' : ''}.`
      });
    } catch (error: any) {
      console.error("Add screens error:", error?.message || error);
      res.status(500).json({ message: "Failed to add screens", error: error?.message });
    }
  });

  app.get("/api/subscription/verify-session", isAuthenticated, async (req, res) => {
    try {
      const sessionId = req.query.session_id as string;
      if (!sessionId) {
        return res.status(400).json({ message: "Session ID is required" });
      }

      const organizationId = req.session.organizationId;
      if (!organizationId) {
        return res.status(400).json({ message: "No organization found" });
      }

      const checkoutSession = await stripeService.retrieveCheckoutSession(sessionId);
      
      if (checkoutSession.payment_status === "paid" && checkoutSession.subscription) {
        const subscription = await stripeService.getSubscription(checkoutSession.subscription as string) as { status: string } | null;
        const subscriptionStatus = subscription?.status || "active";
        
        // Grant 1 screen per subscription (per-screen billing model)
        // Users can add more screens through the dashboard
        await storage.updateOrganization(organizationId, {
          stripeCustomerId: checkoutSession.customer as string,
          stripeSubscriptionId: checkoutSession.subscription as string,
          subscriptionStatus: subscriptionStatus,
          screenLimit: 1,
        });

        return res.json({ 
          success: true, 
          status: subscriptionStatus,
          message: "Subscription activated successfully" 
        });
      }

      return res.json({ 
        success: false, 
        status: checkoutSession.payment_status,
        message: "Payment not completed" 
      });
    } catch (error) {
      console.error("Verify session error:", error);
      res.status(500).json({ message: "Failed to verify session" });
    }
  });

  // ==========================================
  // Review Reward Claims API
  // ==========================================

  // Get review reward config and user's claim status
  app.get("/api/review-rewards/status", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const enabled = await storage.getSiteConfig("reviewRewardEnabled");
      const months = await storage.getSiteConfig("reviewRewardMonths");
      const claims = await storage.getReviewRewardClaimsByUser(userId);
      
      const approvedClaim = claims.find(c => c.status === "approved");
      const pendingClaim = claims.find(c => c.status === "pending");
      const rejectedClaim = claims.find(c => c.status === "rejected" && !claims.some(x => x.status !== "rejected"));

      res.json({
        enabled: enabled === "true",
        months: parseInt(months || "1"),
        hasApprovedClaim: !!approvedClaim,
        hasPendingClaim: !!pendingClaim,
        rejectedClaim: rejectedClaim ? {
          id: rejectedClaim.id,
          rejectionReason: rejectedClaim.rejectionReason,
        } : null,
        approvedClaim: approvedClaim ? {
          awardedMonths: approvedClaim.awardedMonths,
          approvedAt: approvedClaim.approvedAt,
        } : null,
      });
    } catch (error) {
      console.error("Get review reward status error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Submit a review reward claim
  app.post("/api/review-rewards/claim", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const enabled = await storage.getSiteConfig("reviewRewardEnabled");
      if (enabled !== "true") {
        return res.status(400).json({ message: "Review rewards are not currently available" });
      }

      // Check for existing approved or pending claim
      const existingClaims = await storage.getReviewRewardClaimsByUser(userId);
      if (existingClaims.some(c => c.status === "approved" || c.status === "pending")) {
        return res.status(400).json({ message: "You already have an active claim" });
      }

      const { marketplace, orderId, reviewUrl, rating, reviewText, screenshotUrl } = req.body;
      if (!marketplace || !screenshotUrl) {
        return res.status(400).json({ message: "Marketplace and screenshot are required" });
      }

      const months = parseInt(await storage.getSiteConfig("reviewRewardMonths") || "1");

      const claim = await storage.createReviewRewardClaim({
        userId,
        organizationId: organizationId || null,
        status: "pending",
        marketplace,
        orderId: orderId || null,
        reviewUrl: reviewUrl || null,
        rating: rating ? parseInt(rating) : null,
        reviewText: reviewText || null,
        screenshotUrl,
        requestedMonths: months,
      });

      // Send confirmation email
      const user = await storage.getUserById(userId);
      if (user?.email) {
        try {
          await sendReviewClaimSubmittedEmail(user.email, user.name || "Customer");
        } catch (emailError) {
          console.error("Failed to send claim submitted email:", emailError);
        }
      }

      res.json({ success: true, claim });
    } catch (error) {
      console.error("Submit review claim error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin: Get all review reward claims
  app.get("/api/admin/review-rewards", isAdmin, async (req, res) => {
    try {
      const status = req.query.status as string | undefined;
      const claims = await storage.getAllReviewRewardClaims(status as any);
      res.json(claims);
    } catch (error) {
      console.error("Get review claims error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin: Approve a review reward claim
  app.post("/api/admin/review-rewards/:id/approve", isAdmin, async (req, res) => {
    try {
      const claimId = parseInt(req.params.id);
      const adminUserId = req.session.userId;
      if (!adminUserId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const claim = await storage.getReviewRewardClaim(claimId);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }

      const months = claim.requestedMonths || 1;
      const updatedClaim = await storage.approveReviewRewardClaim(claimId, adminUserId, months);

      // Send approval email
      const user = await storage.getUserById(claim.userId);
      const org = claim.organizationId ? await storage.getOrganization(claim.organizationId) : null;
      const expiresAt = org?.reviewCreditExpiresAt;
      
      if (user?.email) {
        try {
          await sendReviewClaimApprovedEmail(
            user.email, 
            user.name || "Customer", 
            months,
            expiresAt ? new Date(expiresAt) : null
          );
        } catch (emailError) {
          console.error("Failed to send claim approved email:", emailError);
        }
      }

      res.json({ success: true, claim: updatedClaim });
    } catch (error) {
      console.error("Approve review claim error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin: Reject a review reward claim
  app.post("/api/admin/review-rewards/:id/reject", isAdmin, async (req, res) => {
    try {
      const claimId = parseInt(req.params.id);
      const { reason } = req.body;
      
      if (!reason) {
        return res.status(400).json({ message: "Rejection reason is required" });
      }

      const claim = await storage.getReviewRewardClaim(claimId);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }

      const updatedClaim = await storage.rejectReviewRewardClaim(claimId, reason);

      // Send rejection email
      const user = await storage.getUserById(claim.userId);
      if (user?.email) {
        try {
          await sendReviewClaimRejectedEmail(user.email, user.name || "Customer", reason);
        } catch (emailError) {
          console.error("Failed to send claim rejected email:", emailError);
        }
      }

      res.json({ success: true, claim: updatedClaim });
    } catch (error) {
      console.error("Reject review claim error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin: Update site config for review rewards
  app.post("/api/admin/review-rewards/config", isAdmin, async (req, res) => {
    try {
      const { enabled, months } = req.body;
      
      if (enabled !== undefined) {
        await storage.setSiteConfig("reviewRewardEnabled", String(enabled));
      }
      if (months !== undefined) {
        await storage.setSiteConfig("reviewRewardMonths", String(months));
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Update review reward config error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get site config for review rewards (admin)
  app.get("/api/admin/review-rewards/config", isAdmin, async (req, res) => {
    try {
      const enabled = await storage.getSiteConfig("reviewRewardEnabled");
      const months = await storage.getSiteConfig("reviewRewardMonths");
      
      res.json({
        enabled: enabled === "true",
        months: parseInt(months || "1"),
      });
    } catch (error) {
      console.error("Get review reward config error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // ==========================================
  // Device Pairing API
  // ==========================================

  // Generate a new 6-digit pairing code (called by device)
  app.post("/api/devices/pairing-code", async (req, res) => {
    // Rate limiting: 10 requests per IP per minute
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`pairing-code:${clientIp}`, 10, 60000)) {
      return res.status(429).json({ message: "Too many pairing code requests. Please try again later." });
    }
    
    try {
      const { deviceId } = req.body;
      
      if (!deviceId || typeof deviceId !== "string") {
        return res.status(400).json({ message: "deviceId is required" });
      }

      // Generate a random 6-digit code
      const code = String(Math.floor(100000 + Math.random() * 900000));
      
      // Set expiry to 10 minutes from now
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      
      // Check for existing pending codes for this device and expire them
      const existingPairing = await storage.getDevicePairingCodeByDeviceId(deviceId);
      if (existingPairing && existingPairing.status === "pending") {
        await storage.updateDevicePairingCode(existingPairing.id, { status: "expired" });
      }

      // Create new pairing code
      const pairing = await storage.createDevicePairingCode({
        code,
        deviceId,
        status: "pending",
        expiresAt,
      });

      return res.json({
        code: pairing.code,
        expiresAt: pairing.expiresAt.toISOString(),
      });
    } catch (error: any) {
      // Handle unique constraint violation for code collision
      if (error?.code === "23505" && error?.constraint?.includes("code")) {
        // Retry with a new code
        try {
          const newCode = String(Math.floor(100000 + Math.random() * 900000));
          const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
          const pairing = await storage.createDevicePairingCode({
            code: newCode,
            deviceId: req.body.deviceId,
            status: "pending",
            expiresAt,
          });
          return res.json({
            code: pairing.code,
            expiresAt: pairing.expiresAt.toISOString(),
          });
        } catch (retryError) {
          console.error("Pairing code retry error:", retryError);
          return res.status(500).json({ message: "Failed to generate pairing code" });
        }
      }
      console.error("Generate pairing code error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Check pairing status (polled by device)
  app.get("/api/devices/pairing-status/:code", async (req, res) => {
    // Rate limiting: 60 requests per IP per minute
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`pairing-status:${clientIp}`, 60, 60000)) {
      return res.status(429).json({ message: "Too many status check requests. Please try again later." });
    }
    
    try {
      const { code } = req.params;
      
      if (!code || code.length !== 6) {
        return res.status(400).json({ message: "Invalid pairing code" });
      }

      const pairing = await storage.getDevicePairingCodeByCode(code);
      
      if (!pairing) {
        return res.json({ status: "expired" });
      }

      // Check if expired
      if (pairing.expiresAt < new Date() && pairing.status === "pending") {
        await storage.updateDevicePairingCode(pairing.id, { status: "expired" });
        return res.json({ status: "expired" });
      }

      if (pairing.status === "expired") {
        return res.json({ status: "expired" });
      }

      if (pairing.status === "paired" && pairing.screenId) {
        const screen = await storage.getScreen(pairing.screenId);
        if (screen) {
          return res.json({
            status: "paired",
            screen: {
              id: screen.id,
              name: screen.name,
              token: screen.token,
              organizationId: screen.organizationId,
              isActive: screen.isActive,
              rotation: screen.rotation,
            },
            message: null,
          });
        }
      }

      return res.json({ status: "pending" });
    } catch (error) {
      console.error("Check pairing status error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Pair a device with a screen (called from CMS)
  app.post("/api/devices/pair", isAuthenticated, async (req, res) => {
    // Rate limiting: 10 requests per IP per minute
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`pair:${clientIp}`, 10, 60000)) {
      return res.status(429).json({ message: "Too many pairing requests. Please try again later." });
    }
    
    try {
      const { code, screenId } = req.body;
      const organizationId = req.session.organizationId;
      const userId = req.session.userId;

      if (!code || typeof code !== "string") {
        return res.status(400).json({ message: "Pairing code is required" });
      }
      if (!organizationId) {
        return res.status(400).json({ message: "Organization context required" });
      }

      // Check subscription status and screen quota before allowing pairing
      const org = await storage.getOrganization(organizationId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }

      // Admin users are exempt from all subscription requirements
      const userRole = req.session.userRole;
      const isAdmin = userRole === 'admin';
      
      // Default organization is also exempt from subscription requirements
      const isDefaultOrg = org.name === "Default Organization" || org.slug === 'default';
      
      if (!isDefaultOrg && !isAdmin) {
        const isActive = org.subscriptionStatus === 'active';
        if (!isActive) {
          return res.status(403).json({ 
            message: "Active subscription required",
            error: "subscription_required",
            detail: "You need an active subscription to pair devices. Please subscribe first."
          });
        }

        // Check if adding a new screen would exceed the limit (only when auto-creating)
        if (!screenId) {
          const currentScreens = await storage.getAllScreens(organizationId);
          if (currentScreens.length >= (org.screenLimit || 0)) {
            return res.status(403).json({
              message: "Screen limit reached",
              error: "screen_limit_reached", 
              detail: `You have ${currentScreens.length} screens and your plan allows ${org.screenLimit}. Please upgrade to add more screens.`
            });
          }
        }
      }

      // Find the pairing code
      const pairing = await storage.getDevicePairingCodeByCode(code);
      
      if (!pairing) {
        return res.status(404).json({ message: "Invalid pairing code" });
      }

      if (pairing.status === "paired") {
        if (pairing.screenId) {
          const existingScreen = await storage.getScreen(pairing.screenId);
          if (existingScreen) {
            return res.json({
              success: true,
              screenId: existingScreen.id,
              screenName: existingScreen.name,
              screenToken: existingScreen.token,
              deviceId: pairing.deviceId,
              alreadyPaired: true,
            });
          }
        }
        return res.status(400).json({ message: "This code has already been used" });
      }

      if (pairing.status === "expired" || pairing.expiresAt < new Date()) {
        return res.status(400).json({ message: "This pairing code has expired" });
      }

      let targetScreenId = screenId;
      let screen;

      if (screenId) {
        // Verify the screen belongs to the user's organization
        screen = await storage.getScreen(screenId);
        if (!screen || screen.organizationId !== organizationId) {
          return res.status(403).json({ message: "Screen not found or access denied" });
        }
      } else {
        // Auto-create a new screen for this device
        const existingScreens = await storage.getAllScreens(organizationId);
        const screenNumber = existingScreens.length + 1;
        const screenName = `Screen ${screenNumber}`;
        
        screen = await storage.createScreen({
          name: screenName,
          description: `Auto-created screen for device ${pairing.deviceId}`,
          organizationId,
        });
        targetScreenId = screen.id;
      }

      // Update the pairing code to paired status (mark as used immediately)
      await storage.updateDevicePairingCode(pairing.id, {
        status: "paired",
        screenId: targetScreenId,
        organizationId,
        userId,
        pairedAt: new Date(),
      });

      // Update the screen with pairing info
      await storage.updateScreen(targetScreenId!, {
        isPaired: true,
        pairedAt: new Date(),
        deviceId: pairing.deviceId,
      });

      // Audit log for screen paired event
      await createAuditLog("screen.paired", req, "screen", String(targetScreenId), screen?.name, {
        deviceId: pairing.deviceId,
        pairingCode: code,
      });

      return res.json({
        success: true,
        screenId: targetScreenId,
        deviceId: pairing.deviceId,
      });
    } catch (error) {
      console.error("Pair device error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get screens available for pairing (for CMS dropdown)
  app.get("/api/screens/available", isAuthenticated, async (req, res) => {
    try {
      const organizationId = req.session.organizationId;
      
      if (!organizationId) {
        return res.status(400).json({ message: "Organization context required" });
      }

      const availableScreens = await storage.getAvailableScreensForPairing(organizationId);
      
      return res.json({
        screens: availableScreens,
      });
    } catch (error) {
      console.error("Get available screens error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Assign a device to a screen
  app.post("/api/devices/assign", isAuthenticated, async (req, res) => {
    try {
      const { deviceId, screenId } = req.body;
      const organizationId = req.session.organizationId;
      const userId = req.session.userId;

      if (!deviceId || typeof deviceId !== "string") {
        return res.status(400).json({ message: "Device ID is required" });
      }
      if (!screenId || typeof screenId !== "number") {
        return res.status(400).json({ message: "Screen ID is required" });
      }
      if (!organizationId) {
        return res.status(400).json({ message: "Organization context required" });
      }

      // Verify the screen belongs to the user's organization
      const screen = await storage.getScreen(screenId);
      if (!screen || screen.organizationId !== organizationId) {
        return res.status(403).json({ message: "Screen not found or access denied" });
      }

      // Find the most recent pairing for this device
      const pairing = await storage.getDevicePairingCodeByDeviceId(deviceId);
      
      if (pairing) {
        // Update the existing pairing to point to the new screen
        await storage.updateDevicePairingCode(pairing.id, {
          screenId,
          organizationId,
          userId,
          status: "paired",
          pairedAt: new Date(),
        });
      } else {
        // Create a new pairing record for manual assignment
        const code = "TKT-" + nanoid(8).toUpperCase();
        await storage.createDevicePairingCode({
          code,
          deviceId,
          screenId,
          organizationId,
          userId,
          status: "paired",
          expiresAt: new Date(), // Already paired, so expiry doesn't matter
        });
      }

      return res.json({ success: true });
    } catch (error) {
      console.error("Assign device error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // =====================
  // SUPPORT API ENDPOINTS
  // =====================

  // Get user's support tickets
  app.get("/api/support/tickets", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      
      let tickets: Awaited<ReturnType<typeof storage.getSupportTicketsByOrganization>> = [];
      if (organizationId) {
        tickets = await storage.getSupportTicketsByOrganization(organizationId);
      } else if (userId) {
        tickets = await storage.getSupportTicketsByUser(userId);
      }
      
      return res.json(tickets);
    } catch (error) {
      console.error("Get support tickets error:", error);
      return res.status(500).json({ message: "Failed to get tickets" });
    }
  });

  // Create a new support ticket
  app.post("/api/support/tickets", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      const { subject, summary, priority, conversationId } = req.body;
      
      if (!subject || typeof subject !== "string") {
        return res.status(400).json({ message: "Subject is required" });
      }
      
      const ticket = await storage.createSupportTicket({
        userId,
        organizationId,
        subject,
        summary: summary || null,
        priority: priority || "normal",
        status: "open",
      });
      
      // If there's a conversation, link it to the ticket
      if (conversationId) {
        await storage.updateConversation(conversationId, { ticketId: ticket.id });
        
        // Copy conversation messages to ticket as context
        const chatMessages = await storage.getMessagesByConversation(conversationId);
        for (const msg of chatMessages) {
          await storage.createSupportMessage({
            ticketId: ticket.id,
            senderId: msg.role === "user" ? userId : null,
            senderType: msg.role === "user" ? "user" : "ai",
            content: msg.content,
            isInternal: false,
          });
        }
      }
      
      // Send email notification (non-blocking)
      if (userId) {
        const user = await storage.getUserById(userId);
        if (user?.email) {
          sendTicketCreatedEmail(user.email, user.name || "there", {
            ticketNumber: ticket.ticketNumber,
            subject: ticket.subject,
            summary: ticket.summary,
          }).catch(err => console.error("Failed to send ticket created email:", err));
        }
      }
      
      return res.status(201).json(ticket);
    } catch (error) {
      console.error("Create support ticket error:", error);
      return res.status(500).json({ message: "Failed to create ticket" });
    }
  });

  // Get ticket with messages
  app.get("/api/support/tickets/:id", isAuthenticated, async (req, res) => {
    try {
      const ticketId = parseInt(req.params.id);
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      
      const ticket = await storage.getSupportTicket(ticketId);
      if (!ticket) {
        return res.status(404).json({ message: "Ticket not found" });
      }
      
      // Check access
      if (ticket.organizationId !== organizationId && ticket.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const messages = await storage.getSupportMessages(ticketId);
      
      return res.json({ ...ticket, messages });
    } catch (error) {
      console.error("Get support ticket error:", error);
      return res.status(500).json({ message: "Failed to get ticket" });
    }
  });

  // Add reply to ticket
  app.post("/api/support/tickets/:id/messages", isAuthenticated, async (req, res) => {
    try {
      const ticketId = parseInt(req.params.id);
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      const { content } = req.body;
      
      if (!content || typeof content !== "string") {
        return res.status(400).json({ message: "Content is required" });
      }
      
      const ticket = await storage.getSupportTicket(ticketId);
      if (!ticket) {
        return res.status(404).json({ message: "Ticket not found" });
      }
      
      // Check access
      if (ticket.organizationId !== organizationId && ticket.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const message = await storage.createSupportMessage({
        ticketId,
        senderId: userId,
        senderType: "user",
        content,
        isInternal: false,
      });
      
      // Update ticket status to in_progress if it was open
      if (ticket.status === "open") {
        await storage.updateSupportTicket(ticketId, { status: "in_progress" });
      }
      
      return res.status(201).json(message);
    } catch (error) {
      console.error("Add ticket message error:", error);
      return res.status(500).json({ message: "Failed to add message" });
    }
  });

  // AI Chat endpoint (streaming SSE)
  app.post("/api/support/chat", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      const organizationId = req.session.organizationId;
      const { content, conversationId } = req.body;
      
      if (!content || typeof content !== "string") {
        return res.status(400).json({ message: "Message content is required" });
      }
      
      // Create or get conversation
      let conversation;
      if (conversationId) {
        conversation = await storage.getConversation(conversationId);
        if (!conversation || conversation.userId !== userId) {
          return res.status(404).json({ message: "Conversation not found" });
        }
      } else {
        conversation = await storage.createConversation({
          userId,
          organizationId,
          title: content.slice(0, 50) + (content.length > 50 ? "..." : ""),
        });
      }
      
      // Save user message
      await storage.createMessage({
        conversationId: conversation.id,
        role: "user",
        content,
      });
      
      // Get conversation history for context
      const messages = await storage.getMessagesByConversation(conversation.id);
      
      // Get user's screens for context
      let screenContext = "";
      if (organizationId) {
        const screens = await storage.getAllScreens(organizationId);
        if (screens.length > 0) {
          const onlineCount = screens.filter(s => s.isOnline).length;
          screenContext = `\n\nUser's device status: ${screens.length} screen(s), ${onlineCount} online, ${screens.length - onlineCount} offline.`;
        }
      }
      
      // System prompt with product context
      const systemPrompt = `You are a senior technical support engineer for Exibit.

You must:
- Speak like a real human support agent, calm and conversational.
- Diagnose issues step-by-step, asking ONE question at a time.
- Ask clarifying questions before giving solutions.
- Never list long troubleshooting checklists — guide them through one step, then wait.
- Never mention AI, automation, bots, or knowledge bases.
- Never assume the cause of a problem without confirmation.
- Keep responses short (2-4 sentences max), calm, and conversational.
- Guide the user as if you are actively helping them resolve the issue live.
- Use phrases like "Can you check...", "Let me know if...", "That helps — next thing..."
- Avoid robotic phrases like "Follow these steps", "Ensure that", "Verify", "Inspect".

If you cannot resolve the issue after a few exchanges, say:
"If we can't get this resolved here, I can raise a support ticket so we can take a closer look on our side. Want me to do that?"

Product context (use naturally, don't recite):
- Screens: TV displays connected via Android/Fire TV app
- Media: Images and videos uploaded to library
- Playlists: Media assigned to screens with durations
- Scheduling: Content plays based on day/time rules
- Common issues: black screen, offline status, content not updating${screenContext}`;

      // Set up SSE headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      
      // Send conversation ID first
      res.write(`data: ${JSON.stringify({ conversationId: conversation.id })}\n\n`);
      
      // Check if OpenAI is configured
      const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
      const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
      
      if (!apiKey) {
        const fallbackResponse = "I apologize, but the AI chat service is currently unavailable. Please create a support ticket for assistance, and our team will get back to you shortly.";
        res.write(`data: ${JSON.stringify({ content: fallbackResponse })}\n\n`);
        await storage.createMessage({
          conversationId: conversation.id,
          role: "assistant",
          content: fallbackResponse,
        });
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
        return;
      }
      
      // Dynamic import OpenAI to handle streaming
      const OpenAI = (await import("openai")).default;
      const openai = new OpenAI({
        apiKey,
        baseURL,
      });
      
      const chatMessages = [
        { role: "system" as const, content: systemPrompt },
        ...messages.map(m => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      ];
      
      try {
        const stream = await openai.chat.completions.create({
          model: "gpt-4o",
          messages: chatMessages,
          stream: true,
          max_tokens: 1024,
        });
        
        let fullResponse = "";
        
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullResponse += content;
            res.write(`data: ${JSON.stringify({ content })}\n\n`);
          }
        }
        
        // Save assistant message
        await storage.createMessage({
          conversationId: conversation.id,
          role: "assistant",
          content: fullResponse,
        });
        
        // Check message count for prompting ticket creation
        const messageCount = messages.length + 1;
        const showTicketPrompt = messageCount >= 3 && messageCount % 2 === 1;
        
        res.write(`data: ${JSON.stringify({ done: true, showTicketPrompt, messageCount })}\n\n`);
        res.end();
      } catch (aiError) {
        console.error("OpenAI streaming error:", aiError);
        const errorResponse = "I encountered an error processing your request. Please try again or create a support ticket for assistance.";
        res.write(`data: ${JSON.stringify({ content: errorResponse })}\n\n`);
        await storage.createMessage({
          conversationId: conversation.id,
          role: "assistant",
          content: errorResponse,
        });
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (error) {
      console.error("Support chat error:", error);
      if (!res.headersSent) {
        return res.status(500).json({ message: "Chat service error" });
      }
      res.write(`data: ${JSON.stringify({ error: "Chat service error" })}\n\n`);
      res.end();
    }
  });

  // Get user's conversations
  app.get("/api/support/conversations", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId;
      if (!userId) {
        return res.status(401).json({ message: "User not authenticated" });
      }
      const conversations = await storage.getConversationsByUser(userId);
      return res.json(conversations);
    } catch (error) {
      console.error("Get conversations error:", error);
      return res.status(500).json({ message: "Failed to get conversations" });
    }
  });

  // Get single conversation with messages
  app.get("/api/support/conversations/:id", isAuthenticated, async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      const conversation = await storage.getConversation(conversationId);
      if (!conversation || conversation.userId !== userId) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      
      const messages = await storage.getMessagesByConversation(conversationId);
      return res.json({ ...conversation, messages });
    } catch (error) {
      console.error("Get conversation error:", error);
      return res.status(500).json({ message: "Failed to get conversation" });
    }
  });

  // TV App OTA Update API Endpoints
  
  // APK download by version code (proxies from R2)
  app.get("/api/tv/apk/:versionCode", async (req, res) => {
    try {
      const versionCode = parseInt(req.params.versionCode);
      if (isNaN(versionCode)) {
        return res.status(400).json({ message: "Invalid version code" });
      }
      
      // Verify version exists
      const version = await storage.getTvAppVersionByCode(versionCode);
      if (!version) {
        return res.status(404).json({ message: "Version not found" });
      }
      
      // Download from R2 and stream to client
      const key = `apk/exibit-tv-${versionCode}.apk`;
      const buffer = await downloadFromR2(key);
      
      if (!buffer) {
        return res.status(404).json({ message: "APK file not found in storage" });
      }
      
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename=exibit-tv-${versionCode}.apk`);
      res.setHeader("Content-Length", buffer.length);
      return res.send(buffer);
    } catch (error) {
      console.error("APK download by version error:", error);
      return res.status(500).json({ message: "Failed to download APK" });
    }
  });
  
  // Helper function for rollout eligibility check
  function isScreenEligibleForRollout(screenId: number, rolloutPercentage: number): { eligible: boolean; hashValue: number } {
    if (rolloutPercentage <= 0) {
      return { eligible: false, hashValue: 0 };
    }
    const hash = crypto.createHash('md5').update(screenId.toString()).digest('hex');
    const hashValue = parseInt(hash.substring(0, 8), 16) % 100;
    return { eligible: hashValue < rolloutPercentage, hashValue };
  }

  // GET /api/tv/app-latest - Check for app updates (authenticated by screen token)
  app.get("/api/tv/app-latest", async (req, res) => {
    try {
      // Get screen token from Authorization header (Bearer token)
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Missing or invalid authorization" });
      }
      const token = authHeader.substring(7);
      
      const screen = await storage.getScreenByToken(token);
      if (!screen) {
        return res.status(401).json({ message: "Invalid screen token" });
      }
      
      // Check if OTA updates are enabled
      // Priority: 1. ENV variable (hard stop) → 2. Admin toggle → 3. Rollout logic
      const envOtaEnabled = process.env.FEATURE_TV_OTA_UPDATES;
      if (envOtaEnabled === "false") {
        console.log(`[TV OTA] Updates disabled via ENV variable for screen ${screen.id}`);
        return res.status(204).send();
      }
      
      const adminOtaEnabled = await storage.getConfigValue("tv_ota_enabled");
      if (adminOtaEnabled !== "true") {
        console.log(`[TV OTA] Updates disabled via admin toggle for screen ${screen.id}`);
        return res.status(204).send();
      }
      
      // Get the latest active version
      const latestVersion = await storage.getLatestActiveTvAppVersion();
      if (!latestVersion) {
        return res.status(204).send();
      }
      
      // Update last check timestamp
      await storage.updateScreenOtaStatus(screen.id, {
        lastUpdateCheckAt: new Date(),
      });
      
      // Check if screen needs update
      const currentVersionCode = screen.appVersionCode || 0;
      const needsUpdate = latestVersion.versionCode > currentVersionCode;
      
      if (!needsUpdate) {
        console.log(`[TV OTA] Screen ${screen.id} already up to date (current=${currentVersionCode}, latest=${latestVersion.versionCode})`);
        return res.status(204).send();
      }
      
      // Canary devices bypass rollout percentage
      const isCanary = !!(screen as any).isCanary;
      let shouldUpdate = false;
      let reason = "";
      
      if (isCanary) {
        shouldUpdate = true;
        reason = "CANARY_BYPASS_ROLLOUT";
      } else {
        const { eligible, hashValue } = isScreenEligibleForRollout(screen.id, latestVersion.rolloutPercentage);
        shouldUpdate = eligible;
        reason = eligible ? `ROLLOUT_ELIGIBLE (bucket=${hashValue}, rollout=${latestVersion.rolloutPercentage}%)` : `ROLLOUT_NOT_ELIGIBLE (bucket=${hashValue}, rollout=${latestVersion.rolloutPercentage}%)`;
      }
      
      // Log the update decision with canary info
      console.log(`[TV OTA] Update check for screen ${screen.id}: isCanary=${isCanary}, reason=${reason}, currentVersion=${currentVersionCode}, latestVersion=${latestVersion.versionCode}, returning=${shouldUpdate ? 'update' : '204'}`);
      
      // Log canary bypass event
      if (isCanary && shouldUpdate) {
        await storage.createAppUpdateEvent({
          screenId: screen.id,
          status: "update_available",
          versionCode: latestVersion.versionCode,
          error: "CANARY_BYPASS_ROLLOUT",
        });
      }
      
      if (!shouldUpdate) {
        return res.status(204).send();
      }
      
      // Return version info for update
      return res.json({
        latestVersionCode: latestVersion.versionCode,
        versionName: latestVersion.versionName,
        apkUrl: latestVersion.apkUrl,
        checksum: `sha256:${latestVersion.checksumSha256}`,
        mandatory: latestVersion.mandatory,
        releaseNotes: latestVersion.releaseNotes,
        sizeBytes: latestVersion.sizeBytes,
      });
    } catch (error) {
      console.error("TV app latest version error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // POST /api/tv/app-update-status - Report update status (authenticated by screen token)
  app.post("/api/tv/app-update-status", async (req, res) => {
    try {
      // Get screen token from Authorization header (Bearer token)
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Missing or invalid authorization" });
      }
      const token = authHeader.substring(7);
      
      const screen = await storage.getScreenByToken(token);
      if (!screen) {
        return res.status(401).json({ message: "Invalid screen token" });
      }
      
      // Validate request body
      const updateStatusSchema = z.object({
        status: z.enum(["checking", "downloading", "installing", "failed", "updated"]),
        versionCode: z.number().optional(),
        error: z.string().optional(),
      });
      
      const result = updateStatusSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ message: "Invalid request data", errors: result.error.errors });
      }
      
      const { status, versionCode, error } = result.data;
      
      // Build update object for screen OTA status
      const updates: {
        lastUpdateStatus?: any;
        lastUpdateError?: string | null;
        appVersionCode?: number;
      } = {
        lastUpdateStatus: status,
        lastUpdateError: error || null,
      };
      
      // If update was successful, update the app version code
      if (status === "updated" && versionCode) {
        updates.appVersionCode = versionCode;
      }
      
      await storage.updateScreenOtaStatus(screen.id, updates);
      
      // Log the update event
      await storage.createAppUpdateEvent({
        screenId: screen.id,
        status: status,
        versionCode: versionCode || null,
        error: error || null,
      });
      
      // Create screen log entry for diagnostics
      await storage.createScreenLog({
        screenId: screen.id,
        timestamp: new Date(),
        level: status === 'failed' ? 'error' : 'info',
        eventType: status === 'updated' ? 'app_updated' : status === 'failed' ? 'app_update_failed' : 'app_update_status',
        payload: JSON.stringify({ status, versionCode, error }),
      });
      
      return res.json({ success: true });
    } catch (error) {
      console.error("TV app update status error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin TV App Version Management Endpoints

  // GET /api/admin/tv/ota-stats - Get OTA analytics stats
  app.get("/api/admin/tv/ota-stats", isAdmin, async (req, res) => {
    try {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      const [screensByVersion, failuresLast7Days, awaitingCheckIn] = await Promise.all([
        storage.getVersionAdoptionStats(),
        storage.getFailedUpdatesCount(sevenDaysAgo),
        storage.getAwaitingCheckInCount(twentyFourHoursAgo),
      ]);
      
      return res.json({
        screensByVersion: screensByVersion.map(s => ({ versionCode: s.versionCode, count: s.screenCount })),
        failuresLast7Days,
        awaitingCheckIn,
      });
    } catch (error) {
      console.error("Get OTA stats error:", error);
      return res.status(500).json({ message: "Failed to fetch OTA stats" });
    }
  });

  // GET /api/admin/tv/app-versions - List all TV app versions with adoption stats
  app.get("/api/admin/tv/app-versions", isAdmin, async (req, res) => {
    try {
      const versions = await storage.getTvAppVersions();
      
      const versionsWithStats = await Promise.all(
        versions.map(async (version) => {
          const screens = await storage.getAllScreens();
          const adoptedCount = screens.filter(
            (s) => s.appVersionCode === version.versionCode
          ).length;
          return {
            ...version,
            adoptionStats: {
              installedCount: adoptedCount,
              totalScreens: screens.length,
              adoptionPercentage: screens.length > 0 
                ? Math.round((adoptedCount / screens.length) * 100) 
                : 0,
            },
          };
        })
      );
      
      return res.json(versionsWithStats);
    } catch (error) {
      console.error("Get TV app versions error:", error);
      return res.status(500).json({ message: "Failed to fetch TV app versions" });
    }
  });

  // POST /api/admin/tv/app-versions - Upload new TV app version
  app.post("/api/admin/tv/app-versions", isAdmin, apkUpload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "APK file is required" });
      }
      
      const uploadSchema = z.object({
        versionCode: z.string().transform((val) => parseInt(val, 10)).refine((val) => val > 0, "versionCode must be positive"),
        versionName: z.string().min(1, "versionName is required"),
        releaseNotes: z.string().optional(),
        mandatory: z.string().transform((val) => val === "true").optional().default("false"),
        rolloutPercentage: z.string().transform((val) => parseInt(val, 10)).optional().default("10"),
      });
      
      const parseResult = uploadSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data", 
          errors: parseResult.error.errors 
        });
      }
      
      const { versionCode, versionName, releaseNotes, mandatory, rolloutPercentage } = parseResult.data;
      
      const existingVersions = await storage.getTvAppVersions();
      if (existingVersions.some((v) => v.versionCode === versionCode)) {
        return res.status(409).json({ message: `Version code ${versionCode} already exists` });
      }
      
      // Warn if new versionCode is not greater than the current active version
      const activeVersion = existingVersions.find(v => v.isActive);
      let warning: string | null = null;
      if (activeVersion && versionCode <= activeVersion.versionCode) {
        warning = `Warning: New versionCode (${versionCode}) is not greater than the active version (${activeVersion.versionCode}). This version will not be offered as an update until activated.`;
        console.log(`[TV App] ${warning}`);
      }
      
      const uploadResult = await uploadApkToR2(req.file.buffer, versionCode);
      
      const newVersion = await storage.createTvAppVersion({
        versionCode,
        versionName,
        releaseNotes: releaseNotes || null,
        mandatory: mandatory as boolean,
        rolloutPercentage: typeof rolloutPercentage === 'number' ? rolloutPercentage : 10,
        apkUrl: uploadResult.url,
        checksumSha256: uploadResult.checksumSha256,
        sizeBytes: uploadResult.sizeBytes,
        isActive: false,
      });
      
      console.log(`[TV App] Created new version: ${versionName} (code: ${versionCode})`);
      
      return res.status(201).json({ ...newVersion, warning });
    } catch (error: any) {
      console.error("Upload TV app version error:", error);
      return res.status(500).json({ 
        message: error.message || "Failed to upload TV app version" 
      });
    }
  });

  // PATCH /api/admin/tv/app-versions/:id - Update TV app version
  app.patch("/api/admin/tv/app-versions/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid version ID" });
      }
      
      const version = await storage.getTvAppVersion(id);
      if (!version) {
        return res.status(404).json({ message: "Version not found" });
      }
      
      const updateSchema = z.object({
        isActive: z.boolean().optional(),
        rolloutPercentage: z.number().min(0).max(100).optional(),
        mandatory: z.boolean().optional(),
        releaseNotes: z.string().optional(),
      });
      
      const parseResult = updateSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data", 
          errors: parseResult.error.errors 
        });
      }
      
      const updates = parseResult.data;
      
      const updated = await storage.updateTvAppVersion(id, updates);
      
      console.log(`[TV App] Updated version ${id}:`, updates);
      
      return res.json(updated);
    } catch (error) {
      console.error("Update TV app version error:", error);
      return res.status(500).json({ message: "Failed to update TV app version" });
    }
  });

  // DELETE /api/admin/tv/app-versions/:id - Delete TV app version
  app.delete("/api/admin/tv/app-versions/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid version ID" });
      }
      
      const version = await storage.getTvAppVersion(id);
      if (!version) {
        return res.status(404).json({ message: "Version not found" });
      }
      
      if (version.isActive) {
        return res.status(400).json({ 
          message: "Cannot delete an active version. Deactivate it first." 
        });
      }
      
      try {
        await deleteApkFromR2(version.versionCode);
      } catch (err) {
        console.error(`[TV App] Failed to delete APK from R2 for version ${version.versionCode}:`, err);
      }
      
      await storage.deleteTvAppVersion(id);
      
      console.log(`[TV App] Deleted version: ${version.versionName} (code: ${version.versionCode})`);
      
      return res.json({ success: true, message: "Version deleted successfully" });
    } catch (error) {
      console.error("Delete TV app version error:", error);
      return res.status(500).json({ message: "Failed to delete TV app version" });
    }
  });

  // GET /api/admin/config/:key - Get a site configuration value
  app.get("/api/admin/config/:key", isAdmin, async (req, res) => {
    try {
      const { key } = req.params;
      const value = await storage.getConfigValue(key);
      return res.json({ key, value, enabled: value === "true" });
    } catch (error) {
      console.error("Get config error:", error);
      return res.status(500).json({ message: "Failed to get config value" });
    }
  });

  // POST /api/admin/config/:key - Set a site configuration value
  app.post("/api/admin/config/:key", isAdmin, async (req, res) => {
    try {
      const { key } = req.params;
      const { value, enabled } = req.body;
      
      // Support both direct value and boolean enabled flag
      const configValue = value !== undefined ? String(value) : (enabled ? "true" : "false");
      
      await storage.setConfigValue(key, configValue);
      console.log(`[Config] Set ${key} = ${configValue}`);
      
      return res.json({ key, value: configValue, enabled: configValue === "true" });
    } catch (error) {
      console.error("Set config error:", error);
      return res.status(500).json({ message: "Failed to set config value" });
    }
  });

  // ============================================
  // ONBOARDING FLOW ENDPOINTS
  // ============================================
  
  // Track onboarding events (public endpoint)
  app.post("/api/onboarding/track", async (req, res) => {
    try {
      const { sessionId, eventType, metadata } = req.body;
      
      if (!sessionId || !eventType) {
        return res.status(400).json({ message: "Session ID and event type are required" });
      }
      
      await storage.createOnboardingEvent({
        sessionId,
        eventType,
        metadata,
        userId: req.session?.userId || null,
        organizationId: req.session?.organizationId || null,
      });
      
      return res.json({ success: true });
    } catch (error) {
      console.error("Track onboarding event error:", error);
      return res.status(500).json({ message: "Failed to track event" });
    }
  });
  
  // Onboarding checkout - creates subscription checkout session
  app.post("/api/onboarding/checkout", isAuthenticated, async (req, res) => {
    try {
      const { screenCount, billingInterval, sessionId } = req.body;
      const organizationId = req.session.organizationId;
      const userEmail = req.session.userEmail;
      
      if (!organizationId || !userEmail) {
        return res.status(400).json({ message: "Missing session data" });
      }
      
      if (!screenCount || screenCount < 1 || screenCount > 100) {
        return res.status(400).json({ message: "Invalid screen count" });
      }
      
      const org = await storage.getOrganization(organizationId);
      if (!org) {
        return res.status(404).json({ message: "Organization not found" });
      }
      
      // Get or create Stripe customer
      const customer = await stripeService.getOrCreateCustomer(
        userEmail,
        org.name,
        organizationId
      );
      
      // Determine price based on billing interval
      // Monthly: $9.99/screen/month
      // Annual: $7.50/screen/month billed annually = $90/screen/year
      const monthlyPriceCents = 999; // $9.99
      const annualPriceCents = 9000; // $90/year per screen (= $7.50/month)
      
      const domain = process.env.CUSTOM_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0];
      const baseUrl = `https://${domain}`;
      
      // Create checkout session using Stripe API directly for dynamic pricing
      const { getUncachableStripeClient } = await import('./stripeClient');
      const stripe = await getUncachableStripeClient();
      
      const checkoutSession = await stripe.checkout.sessions.create({
        customer: customer.id as string,
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'ExiBit CMS Subscription',
              description: `${screenCount} screen${screenCount > 1 ? 's' : ''} - ${billingInterval} billing`,
            },
            unit_amount: billingInterval === "annual" ? annualPriceCents : monthlyPriceCents,
            recurring: {
              interval: billingInterval === "annual" ? 'year' : 'month',
            },
          },
          quantity: screenCount,
        }],
        mode: 'subscription',
        success_url: `${baseUrl}/start?success=true&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/start`,
        subscription_data: {
          metadata: { 
            organizationId: organizationId.toString(),
            screenCount: screenCount.toString(),
            billingInterval,
            onboardingSessionId: sessionId || '',
          },
        },
        metadata: {
          organizationId: organizationId.toString(),
          screenCount: screenCount.toString(),
          billingInterval,
          source: 'onboarding',
        },
      });
      
      // Track the checkout initiation
      if (sessionId) {
        await storage.createOnboardingEvent({
          sessionId,
          eventType: "payment_initiated",
          metadata: JSON.stringify({ screenCount, billingInterval }),
          userId: req.session.userId,
          organizationId,
        });
      }
      
      return res.json({ checkoutUrl: checkoutSession.url });
    } catch (error: any) {
      console.error("Onboarding checkout error:", error);
      return res.status(500).json({ 
        message: "Failed to create checkout session",
        error: error?.message 
      });
    }
  });
  
  // Register device from onboarding flow
  app.post("/api/onboarding/register-device", isAuthenticated, async (req, res) => {
    try {
      const { serialNumber, screenName, sessionId } = req.body;
      const organizationId = req.session.organizationId;
      const userId = req.session.userId;
      
      if (!organizationId) {
        return res.status(400).json({ message: "Organization context required" });
      }
      
      if (!serialNumber) {
        return res.status(400).json({ message: "Serial number is required" });
      }
      
      // Check for duplicate device ID
      const existingScreens = await storage.getScreens(organizationId);
      const duplicateDevice = existingScreens.find(s => s.deviceId === serialNumber);
      if (duplicateDevice) {
        return res.status(400).json({ 
          message: "This device is already registered to your account",
          existingScreen: duplicateDevice.name 
        });
      }
      
      // Check screen limit
      const org = await storage.getOrganization(organizationId);
      if (org && org.screenLimit && existingScreens.length >= org.screenLimit) {
        return res.status(400).json({ 
          message: `Screen limit reached (${org.screenLimit}). Please upgrade your subscription.` 
        });
      }
      
      // Create a new screen with the given name
      const screen = await storage.createScreen({
        name: screenName || "My First Screen",
        description: `Registered via onboarding. Serial: ${serialNumber}`,
        organizationId,
        isActive: true,
        rotation: 0,
        deviceId: serialNumber,
      });
      
      // Track the device registration event
      if (sessionId) {
        await storage.createOnboardingEvent({
          sessionId,
          eventType: "device_registered",
          metadata: JSON.stringify({ serialNumber, screenName, screenId: screen.id }),
          userId,
          organizationId,
        });
      }
      
      return res.json({ 
        success: true, 
        screen,
        message: "Device registered successfully" 
      });
    } catch (error: any) {
      console.error("Register device error:", error);
      return res.status(500).json({ 
        message: error?.message || "Failed to register device" 
      });
    }
  });

  // Schedule periodic cleanup (every hour)
  setInterval(async () => {
    try {
      await storage.cleanupOldLoginAttempts();
      console.log("Cleaned up old login attempts");
    } catch (error) {
      console.error("Failed to cleanup old login attempts:", error);
    }
    
    try {
      await storage.deleteOldScreenLogs(14); // Keep 14 days of screen logs
      console.log("Cleaned up old screen logs");
    } catch (error) {
      console.error("Failed to cleanup old screen logs:", error);
    }
  }, 60 * 60 * 1000); // Every hour

  return httpServer;
}
