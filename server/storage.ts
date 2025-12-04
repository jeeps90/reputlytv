import { 
  users, screens, media, screenMedia, scheduleRules,
  type User, type InsertUser,
  type Screen, type InsertScreen,
  type Media, type InsertMedia,
  type ScreenMedia, type InsertScreenMedia,
  type ScheduleRule, type InsertScheduleRule,
  type ScreenWithMedia
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc } from "drizzle-orm";
import { nanoid } from "nanoid";
import bcrypt from "bcryptjs";

function generateScreenToken(): string {
  return nanoid(6);
}

export interface IStorage {
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getAllScreens(): Promise<Screen[]>;
  getScreen(id: number): Promise<Screen | undefined>;
  getScreenByToken(token: string): Promise<Screen | undefined>;
  getScreenWithMedia(id: number): Promise<ScreenWithMedia | undefined>;
  getScreenWithMediaByToken(token: string): Promise<ScreenWithMedia | undefined>;
  createScreen(screen: InsertScreen): Promise<Screen>;
  updateScreen(id: number, screen: Partial<InsertScreen>): Promise<Screen | undefined>;
  deleteScreen(id: number): Promise<void>;
  
  getAllMedia(): Promise<Media[]>;
  getMedia(id: number): Promise<Media | undefined>;
  createMedia(media: InsertMedia): Promise<Media>;
  deleteMedia(id: number): Promise<void>;
  
  getScreenMedia(screenId: number): Promise<(Media & { orderIndex: number })[]>;
  addMediaToScreen(screenId: number, mediaIds: number[]): Promise<void>;
  removeMediaFromScreen(screenId: number, mediaId: number): Promise<void>;
  reorderScreenMedia(screenId: number, mediaId: number, direction: "up" | "down"): Promise<void>;
  
  getScheduleRules(screenId: number): Promise<ScheduleRule[]>;
  createScheduleRule(rule: InsertScheduleRule): Promise<ScheduleRule>;
  deleteScheduleRule(id: number): Promise<void>;
  
  seedAdminUser(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const hashedPassword = await bcrypt.hash(insertUser.password, 10);
    const [user] = await db.insert(users).values({
      ...insertUser,
      password: hashedPassword,
    }).returning();
    return user;
  }

  async getAllScreens(): Promise<Screen[]> {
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
    const token = generateScreenToken();
    const [screen] = await db.insert(screens).values({
      ...insertScreen,
      token,
    }).returning();
    return screen;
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

  async getAllMedia(): Promise<Media[]> {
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

  async getScreenMedia(screenId: number): Promise<(Media & { orderIndex: number })[]> {
    const result = await db
      .select({
        id: media.id,
        filenameOriginal: media.filenameOriginal,
        objectPath: media.objectPath,
        url: media.url,
        mimeType: media.mimeType,
        sizeBytes: media.sizeBytes,
        createdAt: media.createdAt,
        orderIndex: screenMedia.orderIndex,
      })
      .from(screenMedia)
      .innerJoin(media, eq(screenMedia.mediaId, media.id))
      .where(eq(screenMedia.screenId, screenId))
      .orderBy(screenMedia.orderIndex);
    
    return result;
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

  async seedAdminUser(): Promise<void> {
    const adminEmail = process.env.ADMIN_EMAIL || "admin@reputly.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    
    const existing = await this.getUserByEmail(adminEmail);
    if (!existing) {
      await this.createUser({
        email: adminEmail,
        password: adminPassword,
      });
      console.log(`Admin user created: ${adminEmail}`);
    }
  }
}

export const storage = new DatabaseStorage();
