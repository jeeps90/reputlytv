import { 
  users, screens, media, screenMedia, scheduleRules, organizations,
  playbackEvents, screenStatusEvents, mediaSchedules,
  appVersions, reviewRewardClaims, siteConfig, devicePairingCodes,
  supportTickets, supportMessages, conversations, messages,
  auditLogs, loginAttempts, emailVerificationTokens, screenLogs,
  tvAppVersions, appUpdateEvents, orders, onboardingEvents,
  type User, type InsertUser,
  type Screen, type InsertScreen,
  type Media, type InsertMedia,
  type ScreenMedia, type InsertScreenMedia,
  type ScheduleRule, type InsertScheduleRule,
  type ScreenWithMedia, type MediaWithSchedule,
  type Organization, type InsertOrganization,
  type PlaybackEvent, type InsertPlaybackEvent,
  type ScreenStatusEvent, type InsertScreenStatusEvent,
  type MediaSchedule, type InsertMediaSchedule,
  type PasswordResetToken, type InsertPasswordResetToken,
  type AppVersion, type InsertAppVersion,
  type ReviewRewardClaim, type InsertReviewRewardClaim,
  type SiteConfig, type InsertSiteConfig,
  type ReviewRewardStatus,
  type DevicePairingCode, type InsertDevicePairingCode,
  type SupportTicket, type InsertSupportTicket,
  type SupportMessage, type InsertSupportMessage,
  type Conversation, type InsertConversation,
  type Message, type InsertMessage,
  type AuditLog, type InsertAuditLog,
  type LoginAttempt, type InsertLoginAttempt,
  type EmailVerificationToken, type InsertEmailVerificationToken,
  type ScreenLog, type InsertScreenLog,
  type TvAppVersion, type InsertTvAppVersion,
  type AppUpdateEvent, type InsertAppUpdateEvent,
  type AppUpdateStatus,
  type Order, type InsertOrder,
  type OnboardingEvent, type InsertOnboardingEvent,
  passwordResetTokens
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, lt, isNull, gte, count, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import bcrypt from "bcryptjs";

const HEARTBEAT_TIMEOUT_MS = 2 * 60 * 1000;

function generateScreenToken(): string {
  return nanoid(8);
}

export interface IStorage {
  getOrganization(id: number): Promise<Organization | undefined>;
  getOrganizationBySlug(slug: string): Promise<Organization | undefined>;
  getAllOrganizations(): Promise<Organization[]>;
  createOrganization(org: InsertOrganization): Promise<Organization>;
  updateOrganization(id: number, org: Partial<InsertOrganization>): Promise<Organization | undefined>;
  deleteOrganization(id: number): Promise<void>;
  deleteOrganizationData(id: number): Promise<void>;
  
  getUserById(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getAllUsers(organizationId?: number | null): Promise<User[]>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: number, user: Partial<InsertUser>): Promise<User | undefined>;
  deleteUser(id: number): Promise<void>;
  
  getAllScreens(organizationId?: number | null): Promise<Screen[]>;
  getScreen(id: number): Promise<Screen | undefined>;
  getScreenByToken(token: string): Promise<Screen | undefined>;
  getScreenWithMedia(id: number): Promise<ScreenWithMedia | undefined>;
  getScreenWithMediaByToken(token: string): Promise<ScreenWithMedia | undefined>;
  createScreen(screen: InsertScreen): Promise<Screen>;
  updateScreen(id: number, screen: Partial<InsertScreen>): Promise<Screen | undefined>;
  deleteScreen(id: number): Promise<void>;
  
  getAllMedia(organizationId?: number | null): Promise<Media[]>;
  getMedia(id: number): Promise<Media | undefined>;
  getMediaById(id: number, organizationId?: number | null): Promise<Media | undefined>;
  getMediaSlides(parentMediaId: number): Promise<Media[]>;
  createMedia(media: InsertMedia): Promise<Media>;
  updateMedia(id: number, updates: Partial<Media>): Promise<Media | undefined>;
  deleteMedia(id: number): Promise<void>;
  
  getScreenMedia(screenId: number): Promise<(Media & { orderIndex: number })[]>;
  addMediaToScreen(screenId: number, mediaIds: number[]): Promise<void>;
  removeMediaFromScreen(screenId: number, mediaId: number): Promise<void>;
  reorderScreenMedia(screenId: number, mediaId: number, direction: "up" | "down"): Promise<void>;
  updateScreenMediaDuration(screenId: number, mediaId: number, duration: number): Promise<void>;
  
  getScheduleRules(screenId: number): Promise<ScheduleRule[]>;
  createScheduleRule(rule: InsertScheduleRule): Promise<ScheduleRule>;
  deleteScheduleRule(id: number): Promise<void>;
  
  getMediaSchedules(screenMediaId: number): Promise<MediaSchedule[]>;
  getMediaSchedulesByScreen(screenId: number): Promise<MediaSchedule[]>;
  createMediaSchedule(schedule: InsertMediaSchedule): Promise<MediaSchedule>;
  updateMediaSchedule(id: number, schedule: Partial<InsertMediaSchedule>): Promise<MediaSchedule | undefined>;
  deleteMediaSchedule(id: number): Promise<void>;
  getScreenMediaId(screenId: number, mediaId: number): Promise<number | undefined>;
  
  updateScreenHeartbeat(screenId: number): Promise<void>;
  updateScreensOnlineStatus(): Promise<void>;
  
  createPlaybackEvent(event: InsertPlaybackEvent): Promise<PlaybackEvent>;
  getPlaybackEvents(organizationId?: number, since?: Date): Promise<PlaybackEvent[]>;
  createScreenStatusEvent(event: InsertScreenStatusEvent): Promise<ScreenStatusEvent>;
  getScreenStatusEvents(organizationId?: number, since?: Date): Promise<ScreenStatusEvent[]>;
  getAnalyticsSummary(organizationId?: number): Promise<{
    totalScreens: number;
    onlineScreens: number;
    offlineScreens: number;
    totalMediaItems: number;
    totalPlaybackEvents: number;
    playbackEventsToday: number;
    screenUptimePercent: number;
    topMedia: { mediaId: number; filenameOriginal: string; playCount: number }[];
  }>;
  
  createPasswordResetToken(token: InsertPasswordResetToken): Promise<PasswordResetToken>;
  getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenUsed(id: number): Promise<void>;
  updateUserPassword(userId: number, hashedPassword: string): Promise<void>;
  
  // App version management
  getLatestAppVersion(): Promise<AppVersion | undefined>;
  getAllAppVersions(): Promise<AppVersion[]>;
  createAppVersion(version: InsertAppVersion): Promise<AppVersion>;
  updateAppVersion(id: number, version: Partial<InsertAppVersion>): Promise<AppVersion | undefined>;
  deleteAppVersion(id: number): Promise<void>;
  
  // Review reward claims
  getReviewRewardClaim(id: number): Promise<ReviewRewardClaim | undefined>;
  getReviewRewardClaimsByUser(userId: number): Promise<ReviewRewardClaim[]>;
  getAllReviewRewardClaims(status?: ReviewRewardStatus): Promise<(ReviewRewardClaim & { userEmail?: string })[]>;
  createReviewRewardClaim(claim: InsertReviewRewardClaim): Promise<ReviewRewardClaim>;
  updateReviewRewardClaim(id: number, claim: Partial<ReviewRewardClaim>): Promise<ReviewRewardClaim | undefined>;
  approveReviewRewardClaim(id: number, approvedByUserId: number, months: number): Promise<ReviewRewardClaim | undefined>;
  rejectReviewRewardClaim(id: number, reason: string): Promise<ReviewRewardClaim | undefined>;
  
  // Site config
  getSiteConfig(key: string): Promise<string | undefined>;
  setSiteConfig(key: string, value: string): Promise<void>;
  getAllSiteConfig(): Promise<SiteConfig[]>;
  
  // Device pairing
  createDevicePairingCode(pairing: InsertDevicePairingCode): Promise<DevicePairingCode>;
  getDevicePairingCodeByCode(code: string): Promise<DevicePairingCode | undefined>;
  updateDevicePairingCode(id: number, updates: Partial<DevicePairingCode>): Promise<DevicePairingCode | undefined>;
  getAvailableScreensForPairing(organizationId: number): Promise<{ id: number; name: string }[]>;
  getDevicePairingCodeByDeviceId(deviceId: string): Promise<DevicePairingCode | undefined>;
  
  // Support tickets
  getSupportTicket(id: number): Promise<SupportTicket | undefined>;
  getSupportTicketByNumber(ticketNumber: string): Promise<SupportTicket | undefined>;
  getSupportTicketsByUser(userId: number): Promise<SupportTicket[]>;
  getSupportTicketsByOrganization(organizationId: number): Promise<SupportTicket[]>;
  createSupportTicket(ticket: InsertSupportTicket): Promise<SupportTicket>;
  updateSupportTicket(id: number, updates: Partial<SupportTicket>): Promise<SupportTicket | undefined>;
  getSupportMessages(ticketId: number): Promise<SupportMessage[]>;
  createSupportMessage(message: InsertSupportMessage): Promise<SupportMessage>;
  
  // AI Chat conversations
  getConversation(id: number): Promise<Conversation | undefined>;
  getConversationsByUser(userId: number): Promise<Conversation[]>;
  createConversation(conversation: InsertConversation): Promise<Conversation>;
  updateConversation(id: number, updates: Partial<Conversation>): Promise<Conversation | undefined>;
  deleteConversation(id: number): Promise<void>;
  getMessagesByConversation(conversationId: number): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  
  // Audit Logs
  createAuditLog(data: InsertAuditLog): Promise<AuditLog>;
  getAuditLogs(organizationId: number, limit?: number): Promise<AuditLog[]>;
  
  // Login Attempts (rate limiting)
  createLoginAttempt(data: InsertLoginAttempt): Promise<LoginAttempt>;
  getRecentLoginAttempts(ipAddress: string, minutesAgo: number): Promise<LoginAttempt[]>;
  cleanupOldLoginAttempts(): Promise<void>;
  
  // Email Verification
  createEmailVerificationToken(data: InsertEmailVerificationToken): Promise<EmailVerificationToken>;
  getEmailVerificationToken(token: string): Promise<EmailVerificationToken | undefined>;
  markEmailVerified(userId: number): Promise<void>;
  deleteEmailVerificationTokensByUserId(userId: number): Promise<void>;
  
  // Screen Management (for lockdown/reset)
  rotateScreenToken(screenId: number): Promise<Screen>;
  unpairScreen(screenId: number): Promise<Screen>;
  updateScreenHeartbeatWithVersion(screenId: number, appVersion: string): Promise<void>;
  
  // Screen logs storage methods
  createScreenLog(log: InsertScreenLog): Promise<ScreenLog>;
  createScreenLogs(logs: InsertScreenLog[]): Promise<ScreenLog[]>;
  getScreenLogs(screenId: number, options?: { limit?: number; since?: Date; level?: string; eventType?: string }): Promise<ScreenLog[]>;
  getRecentScreenErrors(screenId: number, limit?: number): Promise<ScreenLog[]>;
  deleteOldScreenLogs(retentionDays: number): Promise<void>;
  updateScreenDiagnosticsRequested(screenId: number): Promise<void>;
  clearScreenDiagnosticsRequest(screenId: number): Promise<void>;
  updateScreenPlaybackSnapshot(screenId: number, snapshot: string): Promise<void>;
  updateScreenHeartbeatFull(screenId: number, data: { appVersion?: string; deviceModel?: string; androidVersion?: string; lastHeartbeatPayload?: string }): Promise<void>;
  
  // TV App OTA Update methods
  getTvAppVersions(): Promise<TvAppVersion[]>;
  getTvAppVersion(id: number): Promise<TvAppVersion | undefined>;
  getTvAppVersionByCode(versionCode: number): Promise<TvAppVersion | undefined>;
  getLatestActiveTvAppVersion(): Promise<TvAppVersion | undefined>;
  createTvAppVersion(version: InsertTvAppVersion): Promise<TvAppVersion>;
  updateTvAppVersion(id: number, updates: Partial<TvAppVersion>): Promise<TvAppVersion | undefined>;
  deleteTvAppVersion(id: number): Promise<void>;
  getVersionAdoptionStats(): Promise<{ versionCode: number; screenCount: number }[]>;
  updateScreenOtaStatus(screenId: number, updates: { lastUpdateCheckAt?: Date; lastUpdateStatus?: AppUpdateStatus; lastUpdateError?: string | null; appVersionCode?: number }): Promise<void>;
  createAppUpdateEvent(event: InsertAppUpdateEvent): Promise<AppUpdateEvent>;
  getFailedUpdatesCount(since: Date): Promise<number>;
  getAwaitingCheckInCount(since: Date): Promise<number>;
  getConfigValue(key: string): Promise<string | undefined>;
  setConfigValue(key: string, value: string, description?: string): Promise<void>;
  
  seedAdminUser(): Promise<void>;
  seedDefaultOrganization(): Promise<Organization>;
  
  // Admin panel methods
  getStaffUsers(): Promise<User[]>;
  getUsersForAdmin(filters?: { 
    plan?: string; 
    status?: string; 
    trialExpiring?: boolean; 
    pastDue?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ users: (User & { organization?: Organization; screensCount?: number })[]; total: number }>;
  getScreensForAdmin(filters?: {
    organizationId?: number;
    isOnline?: boolean;
    isPaired?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ screens: (Screen & { organization?: Organization })[]; total: number }>;
  getTicketsForAdmin(filters?: {
    status?: string;
    priority?: string;
    category?: string;
    assignedTo?: number;
    page?: number;
    limit?: number;
  }): Promise<{ tickets: SupportTicket[]; total: number }>;
  getAuditLogsForAdmin(filters?: {
    action?: string;
    actorUserId?: number;
    organizationId?: number;
    since?: Date;
    page?: number;
    limit?: number;
  }): Promise<{ logs: AuditLog[]; total: number }>;
  updateUserLastLogin(userId: number): Promise<void>;
  getDashboardStats(): Promise<{
    usersCount: number;
    screensCount: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    pastDueSubscriptions: number;
    onlineScreens: number;
    ticketsOpen: number;
    ticketsInProgress: number;
    mrrEstimateCents: number;
  }>;
  getAllTickets(): Promise<SupportTicket[]>;
  
  // Order management
  createOrder(order: InsertOrder): Promise<Order>;
  getOrderById(id: number): Promise<Order | undefined>;
  getOrderByStripeSessionId(sessionId: string): Promise<Order | undefined>;
  getOrdersByEmail(email: string): Promise<Order[]>;
  getUnclaimedOrdersByEmail(email: string): Promise<Order[]>;
  updateOrder(id: number, updates: Partial<Order>): Promise<Order | undefined>;
  claimOrdersForUser(email: string, userId: number, organizationId: number): Promise<number>;
  
  // Onboarding tracking
  createOnboardingEvent(event: InsertOnboardingEvent): Promise<OnboardingEvent>;
  getOnboardingEventsBySession(sessionId: string): Promise<OnboardingEvent[]>;
}

export class DatabaseStorage implements IStorage {
  async getOrganization(id: number): Promise<Organization | undefined> {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, id));
    return org;
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | undefined> {
    const [org] = await db.select().from(organizations).where(eq(organizations.slug, slug));
    return org;
  }

  async getAllOrganizations(): Promise<Organization[]> {
    return db.select().from(organizations).orderBy(desc(organizations.createdAt));
  }

  async createOrganization(insertOrg: InsertOrganization): Promise<Organization> {
    const [org] = await db.insert(organizations).values(insertOrg).returning();
    return org;
  }

  async updateOrganization(id: number, orgUpdate: Partial<InsertOrganization>): Promise<Organization | undefined> {
    const [updated] = await db.update(organizations)
      .set({ ...orgUpdate, updatedAt: new Date() })
      .where(eq(organizations.id, id))
      .returning();
    return updated;
  }

  async deleteOrganization(id: number): Promise<void> {
    await db.delete(organizations).where(eq(organizations.id, id));
  }

  async deleteOrganizationData(id: number): Promise<void> {
    // Use transaction for atomic deletion
    await db.transaction(async (tx) => {
      // Get all screens for this organization
      const orgScreens = await tx.select().from(screens).where(eq(screens.organizationId, id));
      const screenIds = orgScreens.map(s => s.id);
      
      // Delete in order: child tables first, then parent tables
      if (screenIds.length > 0) {
        // Delete playback events
        for (const screenId of screenIds) {
          await tx.delete(playbackEvents).where(eq(playbackEvents.screenId, screenId));
        }
        
        // Delete screen status events
        for (const screenId of screenIds) {
          await tx.delete(screenStatusEvents).where(eq(screenStatusEvents.screenId, screenId));
        }
        
        // Delete media schedules (via screen_media)
        for (const screenId of screenIds) {
          const screenMediaItems = await tx.select().from(screenMedia).where(eq(screenMedia.screenId, screenId));
          for (const sm of screenMediaItems) {
            await tx.delete(mediaSchedules).where(eq(mediaSchedules.screenMediaId, sm.id));
          }
        }
        
        // Delete screen media relationships
        for (const screenId of screenIds) {
          await tx.delete(screenMedia).where(eq(screenMedia.screenId, screenId));
        }
        
        // Delete schedule rules
        for (const screenId of screenIds) {
          await tx.delete(scheduleRules).where(eq(scheduleRules.screenId, screenId));
        }
        
        // Delete screens
        await tx.delete(screens).where(eq(screens.organizationId, id));
      }
      
      // Delete media
      await tx.delete(media).where(eq(media.organizationId, id));
      
      // Delete password reset tokens for org users
      const orgUsers = await tx.select().from(users).where(eq(users.organizationId, id));
      for (const user of orgUsers) {
        await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, user.id));
      }
      
      // Delete users
      await tx.delete(users).where(eq(users.organizationId, id));
      
      // Delete organization
      await tx.delete(organizations).where(eq(organizations.id, id));
    });
  }

  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(sql`lower(${users.email}) = lower(${email})`);
    return user;
  }

  async getAllUsers(organizationId?: number | null): Promise<User[]> {
    if (organizationId !== undefined) {
      if (organizationId === null) {
        return db.select().from(users).where(isNull(users.organizationId)).orderBy(desc(users.createdAt));
      }
      return db.select().from(users).where(eq(users.organizationId, organizationId)).orderBy(desc(users.createdAt));
    }
    return db.select().from(users).orderBy(desc(users.createdAt));
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const hashedPassword = await bcrypt.hash(insertUser.password, 10);
    const normalizedEmail = insertUser.email.toLowerCase().trim();
    const [user] = await db.insert(users).values({
      ...insertUser,
      email: normalizedEmail,
      password: hashedPassword,
    }).returning();
    return user;
  }

  async updateUser(id: number, userUpdate: Partial<InsertUser>): Promise<User | undefined> {
    const updates: Record<string, unknown> = { ...userUpdate };
    if (userUpdate.password) {
      updates.password = await bcrypt.hash(userUpdate.password, 10);
    }
    const [updated] = await db.update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  async deleteUser(id: number): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async getAllScreens(organizationId?: number | null): Promise<Screen[]> {
    if (organizationId !== undefined) {
      if (organizationId === null) {
        return db.select().from(screens).where(isNull(screens.organizationId)).orderBy(desc(screens.createdAt));
      }
      return db.select().from(screens).where(eq(screens.organizationId, organizationId)).orderBy(desc(screens.createdAt));
    }
    return db.select().from(screens).orderBy(desc(screens.createdAt));
  }

  async getScreen(id: number): Promise<Screen | undefined> {
    const [screen] = await db.select().from(screens).where(eq(screens.id, id));
    return screen;
  }

  async getScreenByToken(token: string): Promise<Screen | undefined> {
    const [screen] = await db.select().from(screens).where(eq(screens.token, token));
    return screen;
  }

  async getScreenWithMedia(id: number): Promise<ScreenWithMedia | undefined> {
    const screen = await this.getScreen(id);
    if (!screen) return undefined;
    
    const playlist = await this.getScreenMedia(id);
    const rules = await this.getScheduleRules(id);
    
    return {
      ...screen,
      playlist,
      scheduleRules: rules,
    };
  }

  async getScreenWithMediaByToken(token: string): Promise<ScreenWithMedia | undefined> {
    const screen = await this.getScreenByToken(token);
    if (!screen) return undefined;
    
    const playlist = await this.getScreenMedia(screen.id);
    const rules = await this.getScheduleRules(screen.id);
    
    return {
      ...screen,
      playlist,
      scheduleRules: rules,
    };
  }

  async createScreen(insertScreen: InsertScreen): Promise<Screen> {
    const maxRetries = 5;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const token = generateScreenToken();
        const [screen] = await db.insert(screens).values({
          ...insertScreen,
          token,
        }).returning();
        return screen;
      } catch (error: any) {
        if (error?.code === '23505' && attempt < maxRetries - 1) {
          console.log(`Token collision, retrying (attempt ${attempt + 1})`);
          continue;
        }
        throw error;
      }
    }
    throw new Error("Failed to generate unique screen token after multiple attempts");
  }

  async updateScreen(id: number, screenUpdate: Partial<InsertScreen>): Promise<Screen | undefined> {
    const [updated] = await db.update(screens)
      .set({ ...screenUpdate, updatedAt: new Date() })
      .where(eq(screens.id, id))
      .returning();
    return updated;
  }

  async deleteScreen(id: number): Promise<void> {
    await db.delete(screens).where(eq(screens.id, id));
  }

  async getAllMedia(organizationId?: number | null): Promise<Media[]> {
    if (organizationId !== undefined) {
      if (organizationId === null) {
        return db.select().from(media).where(isNull(media.organizationId)).orderBy(desc(media.createdAt));
      }
      return db.select().from(media).where(eq(media.organizationId, organizationId)).orderBy(desc(media.createdAt));
    }
    return db.select().from(media).orderBy(desc(media.createdAt));
  }

  async getMedia(id: number): Promise<Media | undefined> {
    const [item] = await db.select().from(media).where(eq(media.id, id));
    return item;
  }

  async createMedia(insertMedia: InsertMedia): Promise<Media> {
    const [item] = await db.insert(media).values(insertMedia).returning();
    return item;
  }

  async deleteMedia(id: number): Promise<void> {
    await db.delete(screenMedia).where(eq(screenMedia.mediaId, id));
    await db.delete(media).where(eq(media.id, id));
  }

  async getMediaById(id: number, organizationId?: number | null): Promise<Media | undefined> {
    if (organizationId !== undefined && organizationId !== null) {
      const [item] = await db.select().from(media).where(
        and(eq(media.id, id), eq(media.organizationId, organizationId))
      );
      return item;
    }
    const [item] = await db.select().from(media).where(eq(media.id, id));
    return item;
  }

  async getMediaSlides(parentMediaId: number): Promise<Media[]> {
    return db.select().from(media)
      .where(eq(media.parentMediaId, parentMediaId))
      .orderBy(media.slideIndex);
  }

  async updateMedia(id: number, updates: Partial<Media>): Promise<Media | undefined> {
    const [updated] = await db.update(media)
      .set(updates)
      .where(eq(media.id, id))
      .returning();
    return updated;
  }

  async getScreenMedia(screenId: number): Promise<MediaWithSchedule[]> {
    const result = await db
      .select({
        id: media.id,
        filenameOriginal: media.filenameOriginal,
        objectPath: media.objectPath,
        url: media.url,
        mimeType: media.mimeType,
        sizeBytes: media.sizeBytes,
        organizationId: media.organizationId,
        createdAt: media.createdAt,
        orderIndex: screenMedia.orderIndex,
        screenMediaId: screenMedia.id,
        displayDuration: screenMedia.displayDuration,
      })
      .from(screenMedia)
      .innerJoin(media, eq(screenMedia.mediaId, media.id))
      .where(eq(screenMedia.screenId, screenId))
      .orderBy(screenMedia.orderIndex);
    
    const allSchedules = await this.getMediaSchedulesByScreen(screenId);
    
    return result.map(item => ({
      ...item,
      schedules: allSchedules.filter(s => s.screenMediaId === item.screenMediaId),
    }));
  }

  async addMediaToScreen(screenId: number, mediaIds: number[]): Promise<void> {
    const existing = await db.select().from(screenMedia).where(eq(screenMedia.screenId, screenId));
    const maxOrder = existing.reduce((max, sm) => Math.max(max, sm.orderIndex), -1);
    
    const values = mediaIds.map((mediaId, index) => ({
      screenId,
      mediaId,
      orderIndex: maxOrder + 1 + index,
    }));
    
    if (values.length > 0) {
      await db.insert(screenMedia).values(values);
    }
  }

  async removeMediaFromScreen(screenId: number, mediaId: number): Promise<void> {
    await db.delete(screenMedia).where(
      and(
        eq(screenMedia.screenId, screenId),
        eq(screenMedia.mediaId, mediaId)
      )
    );
  }

  async reorderScreenMedia(screenId: number, mediaId: number, direction: "up" | "down"): Promise<void> {
    const items = await db
      .select()
      .from(screenMedia)
      .where(eq(screenMedia.screenId, screenId))
      .orderBy(screenMedia.orderIndex);
    
    const currentIndex = items.findIndex(item => item.mediaId === mediaId);
    if (currentIndex === -1) return;
    
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    
    const currentItem = items[currentIndex];
    const targetItem = items[targetIndex];
    
    await db.update(screenMedia)
      .set({ orderIndex: targetItem.orderIndex })
      .where(eq(screenMedia.id, currentItem.id));
    
    await db.update(screenMedia)
      .set({ orderIndex: currentItem.orderIndex })
      .where(eq(screenMedia.id, targetItem.id));
  }

  async updateScreenMediaDuration(screenId: number, mediaId: number, duration: number): Promise<void> {
    await db.update(screenMedia)
      .set({ displayDuration: duration })
      .where(and(
        eq(screenMedia.screenId, screenId),
        eq(screenMedia.mediaId, mediaId)
      ));
  }

  async getScheduleRules(screenId: number): Promise<ScheduleRule[]> {
    return db.select().from(scheduleRules).where(eq(scheduleRules.screenId, screenId));
  }

  async createScheduleRule(rule: InsertScheduleRule): Promise<ScheduleRule> {
    const [created] = await db.insert(scheduleRules).values(rule).returning();
    return created;
  }

  async deleteScheduleRule(id: number): Promise<void> {
    await db.delete(scheduleRules).where(eq(scheduleRules.id, id));
  }

  async getMediaSchedules(screenMediaId: number): Promise<MediaSchedule[]> {
    return db.select().from(mediaSchedules).where(eq(mediaSchedules.screenMediaId, screenMediaId));
  }

  async getMediaSchedulesByScreen(screenId: number): Promise<MediaSchedule[]> {
    const screenMediaItems = await db.select({ id: screenMedia.id }).from(screenMedia).where(eq(screenMedia.screenId, screenId));
    const screenMediaIds = screenMediaItems.map(item => item.id);
    
    if (screenMediaIds.length === 0) return [];
    
    const result = await db.select().from(mediaSchedules);
    return result.filter(schedule => screenMediaIds.includes(schedule.screenMediaId));
  }

  async createMediaSchedule(schedule: InsertMediaSchedule): Promise<MediaSchedule> {
    const [created] = await db.insert(mediaSchedules).values(schedule).returning();
    return created;
  }

  async updateMediaSchedule(id: number, scheduleUpdate: Partial<InsertMediaSchedule>): Promise<MediaSchedule | undefined> {
    const [updated] = await db.update(mediaSchedules)
      .set(scheduleUpdate)
      .where(eq(mediaSchedules.id, id))
      .returning();
    return updated;
  }

  async deleteMediaSchedule(id: number): Promise<void> {
    await db.delete(mediaSchedules).where(eq(mediaSchedules.id, id));
  }

  async getScreenMediaId(screenId: number, mediaId: number): Promise<number | undefined> {
    const [result] = await db.select({ id: screenMedia.id })
      .from(screenMedia)
      .where(and(eq(screenMedia.screenId, screenId), eq(screenMedia.mediaId, mediaId)));
    return result?.id;
  }

  async updateScreenHeartbeat(screenId: number): Promise<void> {
    await db.update(screens)
      .set({ 
        lastHeartbeat: new Date(),
        isOnline: true,
        updatedAt: new Date(),
      })
      .where(eq(screens.id, screenId));
  }

  async updateScreensOnlineStatus(): Promise<void> {
    const cutoffTime = new Date(Date.now() - HEARTBEAT_TIMEOUT_MS);
    await db.update(screens)
      .set({ isOnline: false })
      .where(lt(screens.lastHeartbeat, cutoffTime));
  }

  async createPlaybackEvent(event: InsertPlaybackEvent): Promise<PlaybackEvent> {
    const [created] = await db.insert(playbackEvents).values(event).returning();
    return created;
  }

  async getPlaybackEvents(organizationId?: number, since?: Date): Promise<PlaybackEvent[]> {
    const conditions = [];
    if (organizationId !== undefined) {
      conditions.push(eq(playbackEvents.organizationId, organizationId));
    }
    if (since) {
      conditions.push(gte(playbackEvents.createdAt, since));
    }
    
    if (conditions.length > 0) {
      return db.select().from(playbackEvents).where(and(...conditions)).orderBy(desc(playbackEvents.createdAt));
    }
    return db.select().from(playbackEvents).orderBy(desc(playbackEvents.createdAt));
  }

  async createScreenStatusEvent(event: InsertScreenStatusEvent): Promise<ScreenStatusEvent> {
    const [created] = await db.insert(screenStatusEvents).values(event).returning();
    return created;
  }

  async getScreenStatusEvents(organizationId?: number, since?: Date): Promise<ScreenStatusEvent[]> {
    const conditions = [];
    if (organizationId !== undefined) {
      conditions.push(eq(screenStatusEvents.organizationId, organizationId));
    }
    if (since) {
      conditions.push(gte(screenStatusEvents.createdAt, since));
    }
    
    if (conditions.length > 0) {
      return db.select().from(screenStatusEvents).where(and(...conditions)).orderBy(desc(screenStatusEvents.createdAt));
    }
    return db.select().from(screenStatusEvents).orderBy(desc(screenStatusEvents.createdAt));
  }

  async getAnalyticsSummary(organizationId?: number): Promise<{
    totalScreens: number;
    onlineScreens: number;
    offlineScreens: number;
    totalMediaItems: number;
    totalPlaybackEvents: number;
    playbackEventsToday: number;
    screenUptimePercent: number;
    topMedia: { mediaId: number; filenameOriginal: string; playCount: number }[];
  }> {
    const screenCondition = organizationId !== undefined 
      ? eq(screens.organizationId, organizationId) 
      : undefined;
    const mediaCondition = organizationId !== undefined 
      ? eq(media.organizationId, organizationId) 
      : undefined;
    const playbackCondition = organizationId !== undefined 
      ? eq(playbackEvents.organizationId, organizationId) 
      : undefined;
    
    const allScreens = screenCondition 
      ? await db.select().from(screens).where(screenCondition)
      : await db.select().from(screens);
    
    const totalScreens = allScreens.length;
    const onlineScreens = allScreens.filter(s => s.isOnline).length;
    const offlineScreens = totalScreens - onlineScreens;
    
    const allMedia = mediaCondition 
      ? await db.select().from(media).where(mediaCondition)
      : await db.select().from(media);
    const totalMediaItems = allMedia.length;
    
    const allPlayback = playbackCondition 
      ? await db.select().from(playbackEvents).where(playbackCondition)
      : await db.select().from(playbackEvents);
    const totalPlaybackEvents = allPlayback.length;
    
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayConditions = [gte(playbackEvents.createdAt, startOfDay)];
    if (playbackCondition) {
      todayConditions.push(playbackCondition);
    }
    const todayPlayback = await db.select().from(playbackEvents).where(and(...todayConditions));
    const playbackEventsToday = todayPlayback.length;
    
    const screenUptimePercent = totalScreens > 0 ? Math.round((onlineScreens / totalScreens) * 100) : 0;
    
    const topMediaQuery = db
      .select({
        mediaId: playbackEvents.mediaId,
        filenameOriginal: media.filenameOriginal,
        playCount: count(playbackEvents.id),
      })
      .from(playbackEvents)
      .innerJoin(media, eq(playbackEvents.mediaId, media.id))
      .groupBy(playbackEvents.mediaId, media.filenameOriginal)
      .orderBy(desc(count(playbackEvents.id)))
      .limit(5);
    
    const topMediaRaw = playbackCondition
      ? await topMediaQuery.where(playbackCondition)
      : await topMediaQuery;
    
    const topMedia = topMediaRaw.map(m => ({
      mediaId: m.mediaId!,
      filenameOriginal: m.filenameOriginal,
      playCount: Number(m.playCount),
    }));
    
    return {
      totalScreens,
      onlineScreens,
      offlineScreens,
      totalMediaItems,
      totalPlaybackEvents,
      playbackEventsToday,
      screenUptimePercent,
      topMedia,
    };
  }

  async createPasswordResetToken(token: InsertPasswordResetToken): Promise<PasswordResetToken> {
    const [created] = await db.insert(passwordResetTokens).values(token).returning();
    return created;
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined> {
    const [resetToken] = await db.select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, token));
    return resetToken;
  }

  async markPasswordResetTokenUsed(id: number): Promise<void> {
    await db.update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, id));
  }

  async updateUserPassword(userId: number, hashedPassword: string): Promise<void> {
    await db.update(users)
      .set({ password: hashedPassword })
      .where(eq(users.id, userId));
  }

  // App version management
  async getLatestAppVersion(): Promise<AppVersion | undefined> {
    const [version] = await db.select()
      .from(appVersions)
      .where(eq(appVersions.isActive, true))
      .orderBy(desc(appVersions.versionCode))
      .limit(1);
    return version;
  }

  async getAllAppVersions(): Promise<AppVersion[]> {
    return db.select()
      .from(appVersions)
      .orderBy(desc(appVersions.versionCode));
  }

  async createAppVersion(version: InsertAppVersion): Promise<AppVersion> {
    const [created] = await db.insert(appVersions).values(version).returning();
    return created;
  }

  async updateAppVersion(id: number, version: Partial<InsertAppVersion>): Promise<AppVersion | undefined> {
    const [updated] = await db.update(appVersions)
      .set(version)
      .where(eq(appVersions.id, id))
      .returning();
    return updated;
  }

  async deleteAppVersion(id: number): Promise<void> {
    await db.delete(appVersions).where(eq(appVersions.id, id));
  }

  async seedAdminUser(): Promise<void> {
    const defaultOrg = await this.seedDefaultOrganization();
    const adminEmail = process.env.ADMIN_EMAIL || "admin@exibit.ai";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    
    const existing = await this.getUserByEmail(adminEmail);
    if (!existing) {
      await this.createUser({
        email: adminEmail,
        password: adminPassword,
        name: "Admin",
        role: "admin",
        organizationId: defaultOrg.id,
      });
      console.log(`Admin user created: ${adminEmail}`);
    } else {
      const updates: Partial<InsertUser> = {};
      if (existing.role !== "admin") {
        updates.role = "admin";
      }
      if (!existing.organizationId) {
        updates.organizationId = defaultOrg.id;
      }
      if (Object.keys(updates).length > 0) {
        await this.updateUser(existing.id, updates);
        console.log(`Admin user updated: ${adminEmail}`);
      }
    }
  }

  async seedDefaultOrganization(): Promise<Organization> {
    const defaultSlug = "default";
    const existing = await this.getOrganizationBySlug(defaultSlug);
    if (existing) {
      return existing;
    }
    const org = await this.createOrganization({
      name: "Default Organization",
      slug: defaultSlug,
    });
    console.log(`Default organization created: ${org.name}`);
    return org;
  }

  // Review Reward Claims
  async getReviewRewardClaim(id: number): Promise<ReviewRewardClaim | undefined> {
    const [claim] = await db.select().from(reviewRewardClaims).where(eq(reviewRewardClaims.id, id));
    return claim;
  }

  async getReviewRewardClaimsByUser(userId: number): Promise<ReviewRewardClaim[]> {
    return db.select().from(reviewRewardClaims)
      .where(eq(reviewRewardClaims.userId, userId))
      .orderBy(desc(reviewRewardClaims.createdAt));
  }

  async getAllReviewRewardClaims(status?: ReviewRewardStatus): Promise<(ReviewRewardClaim & { userEmail?: string })[]> {
    const query = db.select({
      id: reviewRewardClaims.id,
      userId: reviewRewardClaims.userId,
      organizationId: reviewRewardClaims.organizationId,
      status: reviewRewardClaims.status,
      marketplace: reviewRewardClaims.marketplace,
      orderId: reviewRewardClaims.orderId,
      reviewUrl: reviewRewardClaims.reviewUrl,
      rating: reviewRewardClaims.rating,
      reviewText: reviewRewardClaims.reviewText,
      screenshotUrl: reviewRewardClaims.screenshotUrl,
      requestedMonths: reviewRewardClaims.requestedMonths,
      awardedMonths: reviewRewardClaims.awardedMonths,
      notesAdmin: reviewRewardClaims.notesAdmin,
      approvedAt: reviewRewardClaims.approvedAt,
      approvedByUserId: reviewRewardClaims.approvedByUserId,
      rejectedAt: reviewRewardClaims.rejectedAt,
      rejectionReason: reviewRewardClaims.rejectionReason,
      createdAt: reviewRewardClaims.createdAt,
      updatedAt: reviewRewardClaims.updatedAt,
      userEmail: users.email,
    }).from(reviewRewardClaims)
      .leftJoin(users, eq(reviewRewardClaims.userId, users.id))
      .orderBy(desc(reviewRewardClaims.createdAt));
    
    if (status) {
      return query.where(eq(reviewRewardClaims.status, status));
    }
    return query;
  }

  async createReviewRewardClaim(claim: InsertReviewRewardClaim): Promise<ReviewRewardClaim> {
    const [newClaim] = await db.insert(reviewRewardClaims).values(claim).returning();
    return newClaim;
  }

  async updateReviewRewardClaim(id: number, claim: Partial<ReviewRewardClaim>): Promise<ReviewRewardClaim | undefined> {
    const [updated] = await db.update(reviewRewardClaims)
      .set({ ...claim, updatedAt: new Date() })
      .where(eq(reviewRewardClaims.id, id))
      .returning();
    return updated;
  }

  async approveReviewRewardClaim(id: number, approvedByUserId: number, months: number): Promise<ReviewRewardClaim | undefined> {
    const claim = await this.getReviewRewardClaim(id);
    if (!claim) return undefined;

    // Update the claim
    const [updatedClaim] = await db.update(reviewRewardClaims)
      .set({
        status: "approved",
        awardedMonths: months,
        approvedAt: new Date(),
        approvedByUserId,
        updatedAt: new Date(),
      })
      .where(eq(reviewRewardClaims.id, id))
      .returning();

    // Update the organization's review credit expiration
    if (claim.organizationId) {
      const org = await this.getOrganization(claim.organizationId);
      if (org) {
        const now = new Date();
        const currentExpiry = org.reviewCreditExpiresAt ? new Date(org.reviewCreditExpiresAt) : now;
        const baseDate = currentExpiry > now ? currentExpiry : now;
        const newExpiry = new Date(baseDate);
        newExpiry.setMonth(newExpiry.getMonth() + months);
        
        await db.update(organizations)
          .set({ reviewCreditExpiresAt: newExpiry, updatedAt: new Date() })
          .where(eq(organizations.id, claim.organizationId));
      }
    }

    return updatedClaim;
  }

  async rejectReviewRewardClaim(id: number, reason: string): Promise<ReviewRewardClaim | undefined> {
    const [updated] = await db.update(reviewRewardClaims)
      .set({
        status: "rejected",
        rejectedAt: new Date(),
        rejectionReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(reviewRewardClaims.id, id))
      .returning();
    return updated;
  }

  // Site Config
  async getSiteConfig(key: string): Promise<string | undefined> {
    const [config] = await db.select().from(siteConfig).where(eq(siteConfig.key, key));
    return config?.value;
  }

  async setSiteConfig(key: string, value: string): Promise<void> {
    await db.insert(siteConfig)
      .values({ key, value })
      .onConflictDoUpdate({
        target: siteConfig.key,
        set: { value, updatedAt: new Date() },
      });
  }

  async getAllSiteConfig(): Promise<SiteConfig[]> {
    return db.select().from(siteConfig);
  }

  // Device Pairing
  async createDevicePairingCode(pairing: InsertDevicePairingCode): Promise<DevicePairingCode> {
    const [created] = await db.insert(devicePairingCodes).values(pairing).returning();
    return created;
  }

  async getDevicePairingCodeByCode(code: string): Promise<DevicePairingCode | undefined> {
    const [pairing] = await db.select()
      .from(devicePairingCodes)
      .where(eq(devicePairingCodes.code, code));
    return pairing;
  }

  async getDevicePairingCodeByDeviceId(deviceId: string): Promise<DevicePairingCode | undefined> {
    const [pairing] = await db.select()
      .from(devicePairingCodes)
      .where(eq(devicePairingCodes.deviceId, deviceId))
      .orderBy(desc(devicePairingCodes.createdAt))
      .limit(1);
    return pairing;
  }

  async updateDevicePairingCode(id: number, updates: Partial<DevicePairingCode>): Promise<DevicePairingCode | undefined> {
    const [updated] = await db.update(devicePairingCodes)
      .set(updates)
      .where(eq(devicePairingCodes.id, id))
      .returning();
    return updated;
  }

  async getAvailableScreensForPairing(organizationId: number): Promise<{ id: number; name: string }[]> {
    const orgScreens = await db.select({ id: screens.id, name: screens.name })
      .from(screens)
      .where(eq(screens.organizationId, organizationId));
    
    const pairedScreenIds = await db.select({ screenId: devicePairingCodes.screenId })
      .from(devicePairingCodes)
      .where(
        and(
          eq(devicePairingCodes.status, "paired"),
          eq(devicePairingCodes.organizationId, organizationId)
        )
      );
    
    const pairedIds = new Set(pairedScreenIds.map(p => p.screenId).filter(id => id !== null));
    return orgScreens.filter(screen => !pairedIds.has(screen.id));
  }

  // Support Tickets
  async getSupportTicket(id: number): Promise<SupportTicket | undefined> {
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, id));
    return ticket;
  }

  async getSupportTicketByNumber(ticketNumber: string): Promise<SupportTicket | undefined> {
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.ticketNumber, ticketNumber));
    return ticket;
  }

  async getSupportTicketsByUser(userId: number): Promise<SupportTicket[]> {
    return db.select().from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt));
  }

  async getSupportTicketsByOrganization(organizationId: number): Promise<SupportTicket[]> {
    return db.select().from(supportTickets)
      .where(eq(supportTickets.organizationId, organizationId))
      .orderBy(desc(supportTickets.createdAt));
  }

  async createSupportTicket(ticket: InsertSupportTicket): Promise<SupportTicket> {
    const ticketNumber = `TKT-${nanoid(8).toUpperCase()}`;
    const [created] = await db.insert(supportTickets).values({
      ...ticket,
      ticketNumber,
    }).returning();
    return created;
  }

  async updateSupportTicket(id: number, updates: Partial<SupportTicket>): Promise<SupportTicket | undefined> {
    const [updated] = await db.update(supportTickets)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(supportTickets.id, id))
      .returning();
    return updated;
  }

  async getSupportMessages(ticketId: number): Promise<SupportMessage[]> {
    return db.select().from(supportMessages)
      .where(eq(supportMessages.ticketId, ticketId))
      .orderBy(supportMessages.createdAt);
  }

  async createSupportMessage(message: InsertSupportMessage): Promise<SupportMessage> {
    const [created] = await db.insert(supportMessages).values(message).returning();
    return created;
  }

  // AI Chat Conversations
  async getConversation(id: number): Promise<Conversation | undefined> {
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
    return conversation;
  }

  async getConversationsByUser(userId: number): Promise<Conversation[]> {
    return db.select().from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.createdAt));
  }

  async createConversation(conversation: InsertConversation): Promise<Conversation> {
    const [created] = await db.insert(conversations).values(conversation).returning();
    return created;
  }

  async updateConversation(id: number, updates: Partial<Conversation>): Promise<Conversation | undefined> {
    const [updated] = await db.update(conversations)
      .set(updates)
      .where(eq(conversations.id, id))
      .returning();
    return updated;
  }

  async deleteConversation(id: number): Promise<void> {
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
  }

  async getMessagesByConversation(conversationId: number): Promise<Message[]> {
    return db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);
  }

  async createMessage(message: InsertMessage): Promise<Message> {
    const [created] = await db.insert(messages).values(message).returning();
    return created;
  }

  // Audit Logs
  async createAuditLog(data: InsertAuditLog): Promise<AuditLog> {
    const [created] = await db.insert(auditLogs).values(data).returning();
    return created;
  }

  async getAuditLogs(organizationId: number, limit: number = 100): Promise<AuditLog[]> {
    return db.select().from(auditLogs)
      .where(eq(auditLogs.organizationId, organizationId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  }

  // Login Attempts (rate limiting)
  async createLoginAttempt(data: InsertLoginAttempt): Promise<LoginAttempt> {
    const [created] = await db.insert(loginAttempts).values(data).returning();
    return created;
  }

  async getRecentLoginAttempts(ipAddress: string, minutesAgo: number): Promise<LoginAttempt[]> {
    const cutoffTime = new Date(Date.now() - minutesAgo * 60 * 1000);
    return db.select().from(loginAttempts)
      .where(and(
        eq(loginAttempts.ipAddress, ipAddress),
        gte(loginAttempts.createdAt, cutoffTime)
      ))
      .orderBy(desc(loginAttempts.createdAt));
  }

  async cleanupOldLoginAttempts(): Promise<void> {
    const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, cutoffTime));
  }

  // Email Verification
  async createEmailVerificationToken(data: InsertEmailVerificationToken): Promise<EmailVerificationToken> {
    const [created] = await db.insert(emailVerificationTokens).values(data).returning();
    return created;
  }

  async getEmailVerificationToken(token: string): Promise<EmailVerificationToken | undefined> {
    const [result] = await db.select().from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.token, token));
    return result;
  }

  async markEmailVerified(userId: number): Promise<void> {
    await db.update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, userId));
  }

  async deleteEmailVerificationTokensByUserId(userId: number): Promise<void> {
    await db.delete(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, userId));
  }

  // Screen Management (for lockdown/reset)
  async rotateScreenToken(screenId: number): Promise<Screen> {
    const newToken = generateScreenToken();
    const [updated] = await db.update(screens)
      .set({ token: newToken, updatedAt: new Date() })
      .where(eq(screens.id, screenId))
      .returning();
    return updated;
  }

  async unpairScreen(screenId: number): Promise<Screen> {
    const [updated] = await db.update(screens)
      .set({ 
        deviceId: null, 
        isPaired: false, 
        pairedAt: null,
        updatedAt: new Date() 
      })
      .where(eq(screens.id, screenId))
      .returning();
    return updated;
  }

  async updateScreenHeartbeatWithVersion(screenId: number, appVersion: string): Promise<void> {
    await db.update(screens)
      .set({ 
        lastHeartbeat: new Date(),
        isOnline: true,
        appVersion: appVersion,
        updatedAt: new Date()
      })
      .where(eq(screens.id, screenId));
  }

  // Screen logs storage methods
  async createScreenLog(log: InsertScreenLog): Promise<ScreenLog> {
    const [created] = await db.insert(screenLogs).values(log).returning();
    return created;
  }

  async createScreenLogs(logs: InsertScreenLog[]): Promise<ScreenLog[]> {
    if (logs.length === 0) return [];
    const created = await db.insert(screenLogs).values(logs).returning();
    return created;
  }

  async getScreenLogs(screenId: number, options?: { limit?: number; since?: Date; level?: string; eventType?: string }): Promise<ScreenLog[]> {
    const conditions = [eq(screenLogs.screenId, screenId)];
    
    if (options?.since) {
      conditions.push(gte(screenLogs.timestamp, options.since));
    }
    if (options?.level) {
      conditions.push(eq(screenLogs.level, options.level as any));
    }
    if (options?.eventType) {
      conditions.push(eq(screenLogs.eventType, options.eventType as any));
    }

    const limit = Math.min(options?.limit || 100, 200);
    
    return db.select().from(screenLogs)
      .where(and(...conditions))
      .orderBy(desc(screenLogs.timestamp))
      .limit(limit);
  }

  async getRecentScreenErrors(screenId: number, limit: number = 10): Promise<ScreenLog[]> {
    return db.select().from(screenLogs)
      .where(and(
        eq(screenLogs.screenId, screenId),
        eq(screenLogs.level, "ERROR")
      ))
      .orderBy(desc(screenLogs.timestamp))
      .limit(limit);
  }

  async deleteOldScreenLogs(retentionDays: number): Promise<void> {
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    await db.delete(screenLogs).where(lt(screenLogs.timestamp, cutoffDate));
  }

  async updateScreenDiagnosticsRequested(screenId: number): Promise<void> {
    await db.update(screens)
      .set({ diagnosticsRequestedAt: new Date(), updatedAt: new Date() })
      .where(eq(screens.id, screenId));
  }

  async clearScreenDiagnosticsRequest(screenId: number): Promise<void> {
    await db.update(screens)
      .set({ diagnosticsRequestedAt: null, updatedAt: new Date() })
      .where(eq(screens.id, screenId));
  }

  async updateScreenPlaybackSnapshot(screenId: number, snapshot: string): Promise<void> {
    await db.update(screens)
      .set({ 
        lastPlaybackSnapshot: snapshot, 
        lastPlaybackSnapshotAt: new Date(),
        updatedAt: new Date() 
      })
      .where(eq(screens.id, screenId));
  }

  async updateScreenHeartbeatFull(screenId: number, data: { appVersion?: string; deviceModel?: string; androidVersion?: string; lastHeartbeatPayload?: string }): Promise<void> {
    const updates: Record<string, any> = {
      lastHeartbeat: new Date(),
      isOnline: true,
      updatedAt: new Date()
    };
    
    if (data.appVersion) updates.appVersion = data.appVersion;
    if (data.deviceModel) updates.deviceModel = data.deviceModel;
    if (data.androidVersion) updates.androidVersion = data.androidVersion;
    if (data.lastHeartbeatPayload) updates.lastHeartbeatPayload = data.lastHeartbeatPayload;
    
    await db.update(screens)
      .set(updates)
      .where(eq(screens.id, screenId));
  }

  // TV App OTA Update methods
  async getTvAppVersions(): Promise<TvAppVersion[]> {
    return db.select().from(tvAppVersions).orderBy(desc(tvAppVersions.versionCode));
  }

  async getTvAppVersion(id: number): Promise<TvAppVersion | undefined> {
    const [version] = await db.select().from(tvAppVersions).where(eq(tvAppVersions.id, id));
    return version;
  }

  async getTvAppVersionByCode(versionCode: number): Promise<TvAppVersion | undefined> {
    const [version] = await db.select().from(tvAppVersions).where(eq(tvAppVersions.versionCode, versionCode));
    return version;
  }

  async getLatestActiveTvAppVersion(): Promise<TvAppVersion | undefined> {
    const [version] = await db.select()
      .from(tvAppVersions)
      .where(eq(tvAppVersions.isActive, true))
      .orderBy(desc(tvAppVersions.versionCode))
      .limit(1);
    return version;
  }

  async createTvAppVersion(version: InsertTvAppVersion): Promise<TvAppVersion> {
    const [created] = await db.insert(tvAppVersions).values(version).returning();
    return created;
  }

  async updateTvAppVersion(id: number, updates: Partial<TvAppVersion>): Promise<TvAppVersion | undefined> {
    const [updated] = await db.update(tvAppVersions)
      .set(updates)
      .where(eq(tvAppVersions.id, id))
      .returning();
    return updated;
  }

  async deleteTvAppVersion(id: number): Promise<void> {
    await db.delete(tvAppVersions).where(eq(tvAppVersions.id, id));
  }

  async getVersionAdoptionStats(): Promise<{ versionCode: number; screenCount: number }[]> {
    const result = await db.select({
      versionCode: screens.appVersionCode,
      screenCount: count(screens.id),
    })
      .from(screens)
      .where(and(
        eq(screens.isPaired, true),
        sql`${screens.appVersionCode} IS NOT NULL`
      ))
      .groupBy(screens.appVersionCode)
      .orderBy(desc(screens.appVersionCode));
    
    return result.map(r => ({
      versionCode: r.versionCode as number,
      screenCount: Number(r.screenCount),
    }));
  }

  async updateScreenOtaStatus(screenId: number, updates: { lastUpdateCheckAt?: Date; lastUpdateStatus?: AppUpdateStatus; lastUpdateError?: string | null; appVersionCode?: number }): Promise<void> {
    const setData: Record<string, any> = { updatedAt: new Date() };
    
    if (updates.lastUpdateCheckAt !== undefined) setData.lastUpdateCheckAt = updates.lastUpdateCheckAt;
    if (updates.lastUpdateStatus !== undefined) setData.lastUpdateStatus = updates.lastUpdateStatus;
    if (updates.lastUpdateError !== undefined) setData.lastUpdateError = updates.lastUpdateError;
    if (updates.appVersionCode !== undefined) setData.appVersionCode = updates.appVersionCode;
    
    await db.update(screens)
      .set(setData)
      .where(eq(screens.id, screenId));
  }

  async createAppUpdateEvent(event: InsertAppUpdateEvent): Promise<AppUpdateEvent> {
    const [created] = await db.insert(appUpdateEvents).values(event).returning();
    return created;
  }

  async getFailedUpdatesCount(since: Date): Promise<number> {
    const result = await db.select({ count: count() })
      .from(appUpdateEvents)
      .where(and(
        eq(appUpdateEvents.status, 'failed'),
        gte(appUpdateEvents.createdAt, since)
      ));
    return Number(result[0]?.count ?? 0);
  }

  async getAwaitingCheckInCount(since: Date): Promise<number> {
    const result = await db.select({ count: count() })
      .from(screens)
      .where(and(
        eq(screens.isPaired, true),
        sql`(${screens.lastUpdateCheckAt} IS NULL OR ${screens.lastUpdateCheckAt} < ${since})`
      ));
    return Number(result[0]?.count ?? 0);
  }

  async getConfigValue(key: string): Promise<string | undefined> {
    const [config] = await db.select().from(siteConfig).where(eq(siteConfig.key, key));
    return config?.value;
  }

  async setConfigValue(key: string, value: string, description?: string): Promise<void> {
    const existing = await this.getConfigValue(key);
    if (existing !== undefined) {
      await db.update(siteConfig)
        .set({ value, updatedAt: new Date() })
        .where(eq(siteConfig.key, key));
    } else {
      await db.insert(siteConfig).values({ key, value });
    }
  }

  async createOrder(order: InsertOrder): Promise<Order> {
    const [created] = await db.insert(orders).values(order as any).returning();
    return created;
  }

  async getOrderById(id: number): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    return order;
  }

  async getOrderByStripeSessionId(sessionId: string): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.stripeSessionId, sessionId));
    return order;
  }

  async getOrdersByEmail(email: string): Promise<Order[]> {
    return db.select().from(orders).where(eq(orders.email, email.toLowerCase())).orderBy(desc(orders.createdAt));
  }

  async getUnclaimedOrdersByEmail(email: string): Promise<Order[]> {
    return db.select().from(orders).where(
      and(
        eq(orders.email, email.toLowerCase()),
        isNull(orders.userId),
        isNull(orders.claimedAt)
      )
    ).orderBy(desc(orders.createdAt));
  }

  async updateOrder(id: number, updates: Partial<Order>): Promise<Order | undefined> {
    const [updated] = await db.update(orders)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();
    return updated;
  }

  async claimOrdersForUser(email: string, userId: number, organizationId: number): Promise<number> {
    const unclaimed = await this.getUnclaimedOrdersByEmail(email);
    let claimedCount = 0;
    
    for (const order of unclaimed) {
      await this.updateOrder(order.id, {
        userId,
        organizationId,
        claimedAt: new Date(),
      });
      claimedCount++;
    }
    
    return claimedCount;
  }

  async getStaffUsers(): Promise<User[]> {
    return db.select().from(users)
      .where(eq(users.authScope, "staff"))
      .orderBy(desc(users.createdAt));
  }

  async getUsersForAdmin(filters?: { 
    plan?: string; 
    status?: string; 
    trialExpiring?: boolean; 
    pastDue?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ users: (User & { organization?: Organization; screensCount?: number })[]; total: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const offset = (page - 1) * limit;
    
    const conditions: any[] = [eq(users.authScope, "customer")];
    
    const allCustomerUsers = await db.select().from(users)
      .where(and(...conditions))
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset);
    
    const totalResult = await db.select({ count: count() }).from(users)
      .where(and(...conditions));
    const total = Number(totalResult[0]?.count ?? 0);
    
    const enrichedUsers = await Promise.all(allCustomerUsers.map(async (user) => {
      let organization: Organization | undefined;
      let screensCount = 0;
      
      if (user.organizationId) {
        organization = await this.getOrganization(user.organizationId);
        const orgScreens = await db.select({ count: count() }).from(screens)
          .where(eq(screens.organizationId, user.organizationId));
        screensCount = Number(orgScreens[0]?.count ?? 0);
      }
      
      if (filters?.status && organization?.subscriptionStatus !== filters.status) {
        return null;
      }
      if (filters?.pastDue && organization?.subscriptionStatus !== "past_due") {
        return null;
      }
      if (filters?.trialExpiring) {
        if (organization?.subscriptionStatus !== "trialing") {
          return null;
        }
      }
      
      return { ...user, organization, screensCount };
    }));
    
    const filteredUsers = enrichedUsers.filter((u): u is NonNullable<typeof u> => u !== null);
    
    return { users: filteredUsers, total };
  }

  async getScreensForAdmin(filters?: {
    organizationId?: number;
    isOnline?: boolean;
    isPaired?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ screens: (Screen & { organization?: Organization })[]; total: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const offset = (page - 1) * limit;
    
    const conditions: any[] = [];
    
    if (filters?.organizationId !== undefined) {
      conditions.push(eq(screens.organizationId, filters.organizationId));
    }
    if (filters?.isOnline !== undefined) {
      conditions.push(eq(screens.isOnline, filters.isOnline));
    }
    if (filters?.isPaired !== undefined) {
      conditions.push(eq(screens.isPaired, filters.isPaired));
    }
    
    const query = conditions.length > 0 
      ? db.select().from(screens).where(and(...conditions))
      : db.select().from(screens);
    
    const allScreens = await query.orderBy(desc(screens.createdAt)).limit(limit).offset(offset);
    
    const countQuery = conditions.length > 0
      ? db.select({ count: count() }).from(screens).where(and(...conditions))
      : db.select({ count: count() }).from(screens);
    const totalResult = await countQuery;
    const total = Number(totalResult[0]?.count ?? 0);
    
    const enrichedScreens = await Promise.all(allScreens.map(async (screen) => {
      let organization: Organization | undefined;
      if (screen.organizationId) {
        organization = await this.getOrganization(screen.organizationId);
      }
      return { ...screen, organization };
    }));
    
    return { screens: enrichedScreens, total };
  }

  async getTicketsForAdmin(filters?: {
    status?: string;
    priority?: string;
    category?: string;
    assignedTo?: number;
    page?: number;
    limit?: number;
  }): Promise<{ tickets: SupportTicket[]; total: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const offset = (page - 1) * limit;
    
    const conditions: any[] = [];
    
    if (filters?.status) {
      conditions.push(eq(supportTickets.status, filters.status as any));
    }
    if (filters?.priority) {
      conditions.push(eq(supportTickets.priority, filters.priority as any));
    }
    if (filters?.category) {
      conditions.push(eq(supportTickets.category, filters.category as any));
    }
    if (filters?.assignedTo !== undefined) {
      conditions.push(eq(supportTickets.assignedTo, filters.assignedTo));
    }
    
    const query = conditions.length > 0
      ? db.select().from(supportTickets).where(and(...conditions))
      : db.select().from(supportTickets);
    
    const tickets = await query.orderBy(desc(supportTickets.createdAt)).limit(limit).offset(offset);
    
    const countQuery = conditions.length > 0
      ? db.select({ count: count() }).from(supportTickets).where(and(...conditions))
      : db.select({ count: count() }).from(supportTickets);
    const totalResult = await countQuery;
    const total = Number(totalResult[0]?.count ?? 0);
    
    return { tickets, total };
  }

  async getAuditLogsForAdmin(filters?: {
    action?: string;
    actorUserId?: number;
    organizationId?: number;
    since?: Date;
    page?: number;
    limit?: number;
  }): Promise<{ logs: AuditLog[]; total: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 100;
    const offset = (page - 1) * limit;
    
    const conditions: any[] = [];
    
    if (filters?.action) {
      conditions.push(eq(auditLogs.action, filters.action as any));
    }
    if (filters?.actorUserId !== undefined) {
      conditions.push(eq(auditLogs.actorUserId, filters.actorUserId));
    }
    if (filters?.organizationId !== undefined) {
      conditions.push(eq(auditLogs.organizationId, filters.organizationId));
    }
    if (filters?.since) {
      conditions.push(gte(auditLogs.createdAt, filters.since));
    }
    
    const query = conditions.length > 0
      ? db.select().from(auditLogs).where(and(...conditions))
      : db.select().from(auditLogs);
    
    const logs = await query.orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset);
    
    const countQuery = conditions.length > 0
      ? db.select({ count: count() }).from(auditLogs).where(and(...conditions))
      : db.select({ count: count() }).from(auditLogs);
    const totalResult = await countQuery;
    const total = Number(totalResult[0]?.count ?? 0);
    
    return { logs, total };
  }

  async updateUserLastLogin(userId: number): Promise<void> {
    await db.update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, userId));
  }

  async getDashboardStats(): Promise<{
    usersCount: number;
    screensCount: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    pastDueSubscriptions: number;
    onlineScreens: number;
    ticketsOpen: number;
    ticketsInProgress: number;
    mrrEstimateCents: number;
  }> {
    const [usersResult] = await db.select({ count: count() }).from(users)
      .where(eq(users.authScope, "customer"));
    const usersCount = Number(usersResult?.count ?? 0);
    
    const [screensResult] = await db.select({ count: count() }).from(screens);
    const screensCount = Number(screensResult?.count ?? 0);
    
    const [onlineResult] = await db.select({ count: count() }).from(screens)
      .where(eq(screens.isOnline, true));
    const onlineScreens = Number(onlineResult?.count ?? 0);
    
    const [activeResult] = await db.select({ count: count() }).from(organizations)
      .where(eq(organizations.subscriptionStatus, "active"));
    const activeSubscriptions = Number(activeResult?.count ?? 0);
    
    const [trialResult] = await db.select({ count: count() }).from(organizations)
      .where(eq(organizations.subscriptionStatus, "trialing"));
    const trialSubscriptions = Number(trialResult?.count ?? 0);
    
    const [pastDueResult] = await db.select({ count: count() }).from(organizations)
      .where(eq(organizations.subscriptionStatus, "past_due"));
    const pastDueSubscriptions = Number(pastDueResult?.count ?? 0);
    
    const [openTicketsResult] = await db.select({ count: count() }).from(supportTickets)
      .where(eq(supportTickets.status, "open"));
    const ticketsOpen = Number(openTicketsResult?.count ?? 0);
    
    const [inProgressTicketsResult] = await db.select({ count: count() }).from(supportTickets)
      .where(eq(supportTickets.status, "in_progress"));
    const ticketsInProgress = Number(inProgressTicketsResult?.count ?? 0);
    
    const mrrEstimateCents = activeSubscriptions * 2900;
    
    return {
      usersCount,
      screensCount,
      activeSubscriptions,
      trialSubscriptions,
      pastDueSubscriptions,
      onlineScreens,
      ticketsOpen,
      ticketsInProgress,
      mrrEstimateCents,
    };
  }

  async getAllTickets(): Promise<SupportTicket[]> {
    return db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  }

  async createOnboardingEvent(event: InsertOnboardingEvent): Promise<OnboardingEvent> {
    const [created] = await db.insert(onboardingEvents).values(event).returning();
    return created;
  }

  async getOnboardingEventsBySession(sessionId: string): Promise<OnboardingEvent[]> {
    return db.select().from(onboardingEvents)
      .where(eq(onboardingEvents.sessionId, sessionId))
      .orderBy(desc(onboardingEvents.createdAt));
  }
}

export const storage = new DatabaseStorage();
