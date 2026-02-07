import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, integer, timestamp, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const userRoles = ["admin", "editor", "viewer", "customer"] as const;
export type UserRole = typeof userRoles[number];

export const authScopes = ["customer", "staff"] as const;
export type AuthScope = typeof authScopes[number];

export const staffRoles = ["SUPER_ADMIN", "SUPPORT_AGENT", "BILLING_SUPPORT"] as const;
export type StaffRole = typeof staffRoles[number];

export const subscriptionStatuses = ["active", "canceled", "past_due", "inactive"] as const;
export type SubscriptionStatus = typeof subscriptionStatuses[number];

export const organizations = pgTable("organizations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 50 }).notNull().unique(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  subscriptionStatus: text("subscription_status").default("inactive").$type<SubscriptionStatus>(),
  screenLimit: integer("screen_limit").default(0).notNull(),
  reviewCreditExpiresAt: timestamp("review_credit_expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  name: text("name"),
  role: text("role").notNull().default("viewer").$type<UserRole>(),
  authScope: text("auth_scope").default("customer").$type<AuthScope>(),
  staffRole: text("staff_role").$type<StaffRole>(),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  emailVerified: boolean("email_verified").default(false).notNull(),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screenRotations = [0, 90, 180, 270] as const;
export type ScreenRotation = typeof screenRotations[number];

export const mediaTypes = ["image", "video", "document"] as const;
export type MediaType = typeof mediaTypes[number];

export const processingStatuses = ["pending", "processing", "ready", "failed"] as const;
export type ProcessingStatus = typeof processingStatuses[number];

export const processingStages = [
  "upload_received",
  "file_stored", 
  "conversion_started",
  "conversion_in_progress",
  "conversion_completed",
  "conversion_failed",
  "timeout_triggered"
] as const;
export type ProcessingStage = typeof processingStages[number];

export const appUpdateStatuses = ["up_to_date", "update_available", "downloading", "downloading_pending_install", "installing", "installed_on_reboot", "failed", "updated"] as const;
export type AppUpdateStatus = typeof appUpdateStatuses[number];

export const screens = pgTable("screens", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  token: varchar("token", { length: 10 }).notNull().unique(),
  isActive: boolean("is_active").default(true).notNull(),
  rotation: integer("rotation").default(0).notNull().$type<ScreenRotation>(),
  lastHeartbeat: timestamp("last_heartbeat"),
  isOnline: boolean("is_online").default(false).notNull(),
  kioskEnabled: boolean("kiosk_enabled").default(true).notNull(),
  preventSleep: boolean("prevent_sleep").default(true).notNull(),
  adminPin: text("admin_pin"),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  deviceId: text("device_id"),
  appVersion: text("app_version"),
  isPaired: boolean("is_paired").default(false).notNull(),
  pairedAt: timestamp("paired_at"),
  deviceModel: text("device_model"),
  androidVersion: text("android_version"),
  lastHeartbeatPayload: text("last_heartbeat_payload"),
  lastPlaybackSnapshot: text("last_playback_snapshot"),
  lastPlaybackSnapshotAt: timestamp("last_playback_snapshot_at"),
  diagnosticsRequestedAt: timestamp("diagnostics_requested_at"),
  lastSuccessfulSyncAt: timestamp("last_successful_sync_at"),
  appVersionCode: integer("app_version_code"),
  lastUpdateCheckAt: timestamp("last_update_check_at"),
  lastUpdateStatus: text("last_update_status").$type<AppUpdateStatus>(),
  lastUpdateError: text("last_update_error"),
  isCanary: boolean("is_canary").default(false).notNull(),
  tickerEnabled: boolean("ticker_enabled").default(false).notNull(),
  tickerText: text("ticker_text"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  filenameOriginal: text("filename_original").notNull(),
  objectPath: text("object_path").notNull(),
  url: text("url").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  mediaType: text("media_type").default("image").$type<MediaType>(),
  processingStatus: text("processing_status").default("ready").$type<ProcessingStatus>(),
  processingStage: text("processing_stage").$type<ProcessingStage>(),
  processingStartedAt: timestamp("processing_started_at"),
  slideCount: integer("slide_count"),
  parentMediaId: integer("parent_media_id"),
  slideIndex: integer("slide_index"),
  processingError: text("processing_error"),
  slideDuration: integer("slide_duration").default(5),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screenMedia = pgTable("screen_media", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  mediaId: integer("media_id").notNull().references(() => media.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull().default(0),
  displayDuration: integer("display_duration").default(10).notNull(),
});

export const mediaSchedules = pgTable("media_schedules", {
  id: serial("id").primaryKey(),
  screenMediaId: integer("screen_media_id").notNull().references(() => screenMedia.id, { onDelete: "cascade" }),
  daysOfWeek: integer("days_of_week").array().notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const scheduleRules = pgTable("schedule_rules", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const playbackEvents = pgTable("playback_events", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  mediaId: integer("media_id").references(() => media.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull().$type<"start" | "complete" | "skip">(),
  durationSeconds: integer("duration_seconds"),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screenStatusEvents = pgTable("screen_status_events", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  status: text("status").notNull().$type<"online" | "offline">(),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  screens: many(screens),
  media: many(media),
}));

export const usersRelations = relations(users, ({ one }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
}));

export const screensRelations = relations(screens, ({ many, one }) => ({
  screenMedia: many(screenMedia),
  scheduleRules: many(scheduleRules),
  organization: one(organizations, {
    fields: [screens.organizationId],
    references: [organizations.id],
  }),
}));

export const mediaRelations = relations(media, ({ many, one }) => ({
  screenMedia: many(screenMedia),
  organization: one(organizations, {
    fields: [media.organizationId],
    references: [organizations.id],
  }),
}));

export const screenMediaRelations = relations(screenMedia, ({ one, many }) => ({
  screen: one(screens, {
    fields: [screenMedia.screenId],
    references: [screens.id],
  }),
  media: one(media, {
    fields: [screenMedia.mediaId],
    references: [media.id],
  }),
  schedules: many(mediaSchedules),
}));

export const mediaSchedulesRelations = relations(mediaSchedules, ({ one }) => ({
  screenMedia: one(screenMedia, {
    fields: [mediaSchedules.screenMediaId],
    references: [screenMedia.id],
  }),
}));

export const scheduleRulesRelations = relations(scheduleRules, ({ one }) => ({
  screen: one(screens, {
    fields: [scheduleRules.screenId],
    references: [screens.id],
  }),
}));

export const playbackEventsRelations = relations(playbackEvents, ({ one }) => ({
  screen: one(screens, {
    fields: [playbackEvents.screenId],
    references: [screens.id],
  }),
  media: one(media, {
    fields: [playbackEvents.mediaId],
    references: [media.id],
  }),
  organization: one(organizations, {
    fields: [playbackEvents.organizationId],
    references: [organizations.id],
  }),
}));

export const screenStatusEventsRelations = relations(screenStatusEvents, ({ one }) => ({
  screen: one(screens, {
    fields: [screenStatusEvents.screenId],
    references: [screens.id],
  }),
  organization: one(organizations, {
    fields: [screenStatusEvents.organizationId],
    references: [organizations.id],
  }),
}));

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export const insertScreenSchema = createInsertSchema(screens).omit({
  id: true,
  token: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMediaSchema = createInsertSchema(media).omit({
  id: true,
  createdAt: true,
});

export const insertScreenMediaSchema = createInsertSchema(screenMedia).omit({
  id: true,
});

export const insertScheduleRuleSchema = createInsertSchema(scheduleRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMediaScheduleSchema = createInsertSchema(mediaSchedules).omit({
  id: true,
  createdAt: true,
});

export const insertPlaybackEventSchema = createInsertSchema(playbackEvents).omit({
  id: true,
  createdAt: true,
});

export const insertScreenStatusEventSchema = createInsertSchema(screenStatusEvents).omit({
  id: true,
  createdAt: true,
});

export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokens).omit({
  id: true,
  createdAt: true,
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  name: z.string().min(1, "Name is required"),
  organizationName: z.string().min(1, "Organization name is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizations.$inferSelect;

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export type InsertScreen = z.infer<typeof insertScreenSchema>;
export type Screen = typeof screens.$inferSelect;

export type InsertMedia = z.infer<typeof insertMediaSchema>;
export type Media = typeof media.$inferSelect;

export type InsertScreenMedia = z.infer<typeof insertScreenMediaSchema>;
export type ScreenMedia = typeof screenMedia.$inferSelect;

export type InsertScheduleRule = z.infer<typeof insertScheduleRuleSchema>;
export type ScheduleRule = typeof scheduleRules.$inferSelect;

export type InsertMediaSchedule = z.infer<typeof insertMediaScheduleSchema>;
export type MediaSchedule = typeof mediaSchedules.$inferSelect;

export type InsertPlaybackEvent = z.infer<typeof insertPlaybackEventSchema>;
export type PlaybackEvent = typeof playbackEvents.$inferSelect;

export type InsertScreenStatusEvent = z.infer<typeof insertScreenStatusEventSchema>;
export type ScreenStatusEvent = typeof screenStatusEvents.$inferSelect;

export type InsertPasswordResetToken = z.infer<typeof insertPasswordResetTokenSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;

export type MediaWithSchedule = Media & { 
  orderIndex: number;
  screenMediaId: number;
  displayDuration: number;
  schedules: MediaSchedule[];
};

export type ScreenWithMedia = Screen & {
  playlist: MediaWithSchedule[];
  scheduleRules: ScheduleRule[];
};

export type PlayerConfig = {
  screen: Screen;
  playlist: MediaWithSchedule[];
  scheduleRules: ScheduleRule[];
  isScheduleActive: boolean;
  timezone: string;
  subscriptionExpired?: boolean;
};

// App version management for OTA updates
export const appVersions = pgTable("app_versions", {
  id: serial("id").primaryKey(),
  versionCode: integer("version_code").notNull(),
  versionName: text("version_name").notNull(),
  apkUrl: text("apk_url").notNull(),
  forceUpdate: boolean("force_update").default(false).notNull(),
  releaseNotes: text("release_notes"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAppVersionSchema = createInsertSchema(appVersions).omit({
  id: true,
  createdAt: true,
});

export type InsertAppVersion = z.infer<typeof insertAppVersionSchema>;
export type AppVersion = typeof appVersions.$inferSelect;

export type AppVersionResponse = {
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string;
  forceUpdate: boolean;
  releaseNotes: string | null;
};

// Review Reward Claim statuses
export const reviewRewardStatuses = ["pending", "approved", "rejected"] as const;
export type ReviewRewardStatus = typeof reviewRewardStatuses[number];

// Review Reward Claims for Amazon review program
export const reviewRewardClaims = pgTable("review_reward_claims", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  status: text("status").default("pending").notNull().$type<ReviewRewardStatus>(),
  marketplace: text("marketplace").notNull(),
  orderId: text("order_id"),
  reviewUrl: text("review_url"),
  rating: integer("rating"),
  reviewText: text("review_text"),
  screenshotUrl: text("screenshot_url").notNull(),
  requestedMonths: integer("requested_months").default(1).notNull(),
  awardedMonths: integer("awarded_months"),
  notesAdmin: text("notes_admin"),
  approvedAt: timestamp("approved_at"),
  approvedByUserId: integer("approved_by_user_id").references(() => users.id),
  rejectedAt: timestamp("rejected_at"),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Global config for review reward settings
export const siteConfig = pgTable("site_config", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Relations for review reward claims
export const reviewRewardClaimsRelations = relations(reviewRewardClaims, ({ one }) => ({
  user: one(users, {
    fields: [reviewRewardClaims.userId],
    references: [users.id],
  }),
  organization: one(organizations, {
    fields: [reviewRewardClaims.organizationId],
    references: [organizations.id],
  }),
  approvedBy: one(users, {
    fields: [reviewRewardClaims.approvedByUserId],
    references: [users.id],
  }),
}));

// Insert schemas for new tables
export const insertReviewRewardClaimSchema = createInsertSchema(reviewRewardClaims).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  approvedAt: true,
  rejectedAt: true,
  awardedMonths: true,
  approvedByUserId: true,
  rejectionReason: true,
  notesAdmin: true,
});

export const insertSiteConfigSchema = createInsertSchema(siteConfig).omit({
  id: true,
  updatedAt: true,
});

export type InsertReviewRewardClaim = z.infer<typeof insertReviewRewardClaimSchema>;
export type ReviewRewardClaim = typeof reviewRewardClaims.$inferSelect;

export type InsertSiteConfig = z.infer<typeof insertSiteConfigSchema>;
export type SiteConfig = typeof siteConfig.$inferSelect;

// Support ticket categories
export const ticketCategories = ["billing", "playback", "onboarding", "technical", "other"] as const;
export type TicketCategory = typeof ticketCategories[number];

// Support Tickets and AI Chat for customer support
export const supportTickets = pgTable("support_tickets", {
  id: serial("id").primaryKey(),
  ticketNumber: varchar("ticket_number", { length: 20 }).notNull().unique(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  screenId: integer("screen_id").references(() => screens.id, { onDelete: "set null" }),
  deviceId: text("device_id"),
  category: text("category").default("other").$type<TicketCategory>(),
  subject: text("subject").notNull(),
  summary: text("summary"),
  status: text("status").notNull().default("open").$type<"open" | "in_progress" | "resolved" | "closed">(),
  priority: text("priority").notNull().default("normal").$type<"low" | "normal" | "high" | "urgent">(),
  assignedTo: integer("assigned_to").references(() => users.id),
  internalNotes: text("internal_notes"),
  resolvedAt: timestamp("resolved_at"),
  closedAt: timestamp("closed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const supportMessages = pgTable("support_messages", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
  senderId: integer("sender_id").references(() => users.id),
  senderType: text("sender_type").notNull().$type<"user" | "admin" | "ai">(),
  content: text("content").notNull(),
  isInternal: boolean("is_internal").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Device pairing for TV app onboarding
export const devicePairingCodes = pgTable("device_pairing_codes", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 6 }).notNull().unique(),
  deviceId: text("device_id").notNull(),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  userId: integer("user_id").references(() => users.id),
  screenId: integer("screen_id").references(() => screens.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending").$type<"pending" | "paired" | "expired">(),
  expiresAt: timestamp("expires_at").notNull(),
  pairedAt: timestamp("paired_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// AI chat conversations for support
export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  ticketId: integer("ticket_id").references(() => supportTickets.id, { onDelete: "set null" }),
  title: text("title").notNull().default("New Conversation"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull().$type<"user" | "assistant" | "system">(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Relations for support
export const supportTicketsRelations = relations(supportTickets, ({ one, many }) => ({
  user: one(users, { fields: [supportTickets.userId], references: [users.id] }),
  organization: one(organizations, { fields: [supportTickets.organizationId], references: [organizations.id] }),
  assignedUser: one(users, { fields: [supportTickets.assignedTo], references: [users.id] }),
  messages: many(supportMessages),
  conversation: one(conversations),
}));

export const supportMessagesRelations = relations(supportMessages, ({ one }) => ({
  ticket: one(supportTickets, { fields: [supportMessages.ticketId], references: [supportTickets.id] }),
  sender: one(users, { fields: [supportMessages.senderId], references: [users.id] }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  user: one(users, { fields: [conversations.userId], references: [users.id] }),
  organization: one(organizations, { fields: [conversations.organizationId], references: [organizations.id] }),
  ticket: one(supportTickets, { fields: [conversations.ticketId], references: [supportTickets.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
}));

// Insert schemas for support
export const insertSupportTicketSchema = createInsertSchema(supportTickets).omit({
  id: true,
  ticketNumber: true,
  createdAt: true,
  updatedAt: true,
  resolvedAt: true,
  closedAt: true,
});

export const insertSupportMessageSchema = createInsertSchema(supportMessages).omit({
  id: true,
  createdAt: true,
});

export const insertDevicePairingCodeSchema = createInsertSchema(devicePairingCodes).omit({
  id: true,
  createdAt: true,
  pairedAt: true,
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
});

export type InsertSupportTicket = z.infer<typeof insertSupportTicketSchema>;
export type SupportTicket = typeof supportTickets.$inferSelect;
export type InsertSupportMessage = z.infer<typeof insertSupportMessageSchema>;
export type SupportMessage = typeof supportMessages.$inferSelect;
export type InsertDevicePairingCode = z.infer<typeof insertDevicePairingCodeSchema>;
export type DevicePairingCode = typeof devicePairingCodes.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// Audit logs for security events
export const auditLogActions = [
  "screen.paired",
  "screen.unpaired", 
  "screen.reset",
  "screen.token_rotated",
  "screen.disabled",
  "screen.enabled",
  "screen.canary_enabled",
  "screen.canary_disabled",
  "screen.force_sync",
  "user.login",
  "user.login_failed",
  "user.logout",
  "user.registered",
  "content.published",
  "content.uploaded",
  "playlist.updated",
  "ticker.updated",
  "subscription.paused",
  "subscription.resumed",
  "subscription.changed",
  "admin.login",
  "admin.logout",
  "admin.user_viewed",
  "admin.ticket_created",
  "admin.ticket_updated",
  "admin.ticket_replied",
  "admin.note_added",
  "admin.settings_changed",
] as const;
export type AuditLogAction = typeof auditLogActions[number];

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  action: text("action").notNull().$type<AuditLogAction>(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  actorEmail: text("actor_email"),
  targetType: text("target_type"),
  targetId: text("target_id"),
  targetName: text("target_name"),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actorUser: one(users, { fields: [auditLogs.actorUserId], references: [users.id] }),
  organization: one(organizations, { fields: [auditLogs.organizationId], references: [organizations.id] }),
}));

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  createdAt: true,
});

export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;

// Login rate limiting tracking
export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  ipAddress: text("ip_address").notNull(),
  email: text("email"),
  success: boolean("success").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertLoginAttemptSchema = createInsertSchema(loginAttempts).omit({
  id: true,
  createdAt: true,
});

export type InsertLoginAttempt = z.infer<typeof insertLoginAttemptSchema>;
export type LoginAttempt = typeof loginAttempts.$inferSelect;

// Email verification tokens
export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  verifiedAt: timestamp("verified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertEmailVerificationTokenSchema = createInsertSchema(emailVerificationTokens).omit({
  id: true,
  createdAt: true,
  verifiedAt: true,
});

export type InsertEmailVerificationToken = z.infer<typeof insertEmailVerificationTokenSchema>;
export type EmailVerificationToken = typeof emailVerificationTokens.$inferSelect;

// Screen log levels
export const screenLogLevels = ["INFO", "WARN", "ERROR"] as const;
export type ScreenLogLevel = typeof screenLogLevels[number];

// Screen log event types
export const screenLogEventTypes = [
  "APP_STARTED", "APP_RESUMED", "APP_PAUSED", "APP_STOPPED", "DEVICE_BOOT_DETECTED",
  "WIFI_CONNECTED", "WIFI_DISCONNECTED", "NETWORK_STATUS_CHANGED",
  "PAIRING_STARTED", "PAIRING_SUCCESS", "PAIRING_FAILED",
  "PLAYBACK_STARTED", "PLAYBACK_ITEM_RENDERED", "PLAYBACK_ADVANCED",
  "PLAYBACK_STALLED_DETECTED", "PLAYBACK_RECOVERED", "PLAYBACK_LOOP_COMPLETED",
  "PLAYLIST_REFRESH_STARTED", "PLAYLIST_REFRESH_COMPLETED", "PLAYLIST_UNCHANGED",
  "SYNC_STARTED", "SYNC_COMPLETED", "SYNC_FAILED",
  "OFFLINE_MODE_ACTIVE", "MEDIA_FILE_MISSING", "MEDIA_DECODE_ERROR",
  "STORAGE_LOW", "CACHE_CLEARED_DETECTED", "FALLBACK_DEFAULT_ASSET_SHOWN",
  "TOKEN_INVALID", "AUTH_FAILED", "DIAGNOSTICS_UPLOAD"
] as const;
export type ScreenLogEventType = typeof screenLogEventTypes[number];

// Screen health statuses
export const screenHealthStatuses = ["HEALTHY", "ATTENTION", "ERROR"] as const;
export type ScreenHealthStatus = typeof screenHealthStatuses[number];

// Screen logs table for device diagnostics
export const screenLogs = pgTable("screen_logs", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  deviceId: text("device_id"),
  timestamp: timestamp("timestamp").notNull(),
  level: text("level").notNull().$type<ScreenLogLevel>(),
  eventType: text("event_type").notNull().$type<ScreenLogEventType>(),
  appVersion: text("app_version"),
  deviceModel: text("device_model"),
  androidVersion: text("android_version"),
  payload: text("payload"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screenLogsRelations = relations(screenLogs, ({ one }) => ({
  screen: one(screens, { fields: [screenLogs.screenId], references: [screens.id] }),
  organization: one(organizations, { fields: [screenLogs.organizationId], references: [organizations.id] }),
}));

export const insertScreenLogSchema = createInsertSchema(screenLogs).omit({
  id: true,
  createdAt: true,
});

export type InsertScreenLog = z.infer<typeof insertScreenLogSchema>;
export type ScreenLog = typeof screenLogs.$inferSelect;

// TV App Versions for OTA updates
export const tvAppVersions = pgTable("tv_app_versions", {
  id: serial("id").primaryKey(),
  versionCode: integer("version_code").notNull().unique(),
  versionName: text("version_name").notNull(),
  apkUrl: text("apk_url").notNull(),
  checksumSha256: text("checksum_sha256").notNull(),
  mandatory: boolean("mandatory").default(false).notNull(),
  releaseNotes: text("release_notes"),
  rolloutPercentage: integer("rollout_percentage").default(0).notNull(),
  isActive: boolean("is_active").default(false).notNull(),
  sizeBytes: integer("size_bytes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTvAppVersionSchema = createInsertSchema(tvAppVersions).omit({
  id: true,
  createdAt: true,
});

export type InsertTvAppVersion = z.infer<typeof insertTvAppVersionSchema>;
export type TvAppVersion = typeof tvAppVersions.$inferSelect;

// App update events for audit/tracking
export const appUpdateEvents = pgTable("app_update_events", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  status: text("status").notNull().$type<AppUpdateStatus>(),
  versionCode: integer("version_code"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const appUpdateEventsRelations = relations(appUpdateEvents, ({ one }) => ({
  screen: one(screens, { fields: [appUpdateEvents.screenId], references: [screens.id] }),
}));

export const insertAppUpdateEventSchema = createInsertSchema(appUpdateEvents).omit({
  id: true,
  createdAt: true,
});

export type InsertAppUpdateEvent = z.infer<typeof insertAppUpdateEventSchema>;
export type AppUpdateEvent = typeof appUpdateEvents.$inferSelect;

// Order statuses for product purchases
export const orderStatuses = ["pending", "paid", "shipped", "delivered", "cancelled", "refunded"] as const;
export type OrderStatus = typeof orderStatuses[number];

// Product orders table (for TV stick and other physical products)
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  stripeSessionId: text("stripe_session_id"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  productType: text("product_type").notNull().default("tv-stick"),
  productName: text("product_name").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull(),
  totalPriceCents: integer("total_price_cents").notNull(),
  currency: text("currency").notNull().default("usd"),
  status: text("status").notNull().default("pending").$type<OrderStatus>(),
  shippingName: text("shipping_name"),
  shippingAddress: text("shipping_address"),
  shippingCity: text("shipping_city"),
  shippingState: text("shipping_state"),
  shippingPostalCode: text("shipping_postal_code"),
  shippingCountry: text("shipping_country"),
  metadata: text("metadata"),
  claimedAt: timestamp("claimed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  organization: one(organizations, { fields: [orders.organizationId], references: [organizations.id] }),
}));

export const insertOrderSchema = createInsertSchema(orders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Order = typeof orders.$inferSelect;

// Onboarding tracking for QR → start → payment → first upload funnel
export const onboardingEventTypes = [
  "qr_scanned", 
  "start_page_viewed", 
  "screen_count_selected",
  "account_created", 
  "payment_initiated",
  "payment_completed", 
  "device_registered",
  "first_content_uploaded"
] as const;
export type OnboardingEventType = typeof onboardingEventTypes[number];

export const onboardingEvents = pgTable("onboarding_events", {
  id: serial("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  organizationId: integer("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull().$type<OnboardingEventType>(),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const onboardingEventsRelations = relations(onboardingEvents, ({ one }) => ({
  user: one(users, { fields: [onboardingEvents.userId], references: [users.id] }),
  organization: one(organizations, { fields: [onboardingEvents.organizationId], references: [organizations.id] }),
}));

export const insertOnboardingEventSchema = createInsertSchema(onboardingEvents).omit({
  id: true,
  createdAt: true,
});

export type InsertOnboardingEvent = z.infer<typeof insertOnboardingEventSchema>;
export type OnboardingEvent = typeof onboardingEvents.$inferSelect;

// Onboarding session schema for multi-step state persistence
export const onboardingSessionSchema = z.object({
  sessionId: z.string(),
  screenCount: z.number().min(1).max(100).optional(),
  billingInterval: z.enum(["monthly", "annual"]).optional(),
  email: z.string().email().optional(),
  businessName: z.string().optional(),
  step: z.enum(["welcome", "screens", "account", "payment", "device", "complete"]).default("welcome"),
});
