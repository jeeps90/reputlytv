import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, integer, timestamp, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screens = pgTable("screens", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  token: varchar("token", { length: 10 }).notNull().unique(),
  isActive: boolean("is_active").default(true).notNull(),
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screenMedia = pgTable("screen_media", {
  id: serial("id").primaryKey(),
  screenId: integer("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
  mediaId: integer("media_id").notNull().references(() => media.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull().default(0),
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

export const screensRelations = relations(screens, ({ many }) => ({
  screenMedia: many(screenMedia),
  scheduleRules: many(scheduleRules),
}));

export const mediaRelations = relations(media, ({ many }) => ({
  screenMedia: many(screenMedia),
}));

export const screenMediaRelations = relations(screenMedia, ({ one }) => ({
  screen: one(screens, {
    fields: [screenMedia.screenId],
    references: [screens.id],
  }),
  media: one(media, {
    fields: [screenMedia.mediaId],
    references: [media.id],
  }),
}));

export const scheduleRulesRelations = relations(scheduleRules, ({ one }) => ({
  screen: one(screens, {
    fields: [scheduleRules.screenId],
    references: [screens.id],
  }),
}));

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

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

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

export type ScreenWithMedia = Screen & {
  playlist: (Media & { orderIndex: number })[];
  scheduleRules: ScheduleRule[];
};

export type PlayerConfig = {
  screen: Screen;
  playlist: (Media & { orderIndex: number })[];
  scheduleRules: ScheduleRule[];
  isScheduleActive: boolean;
  timezone: string;
};
