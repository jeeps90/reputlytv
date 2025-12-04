import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { 
  insertScreenSchema, insertScheduleRuleSchema, loginSchema 
} from "@shared/schema";
import { z } from "zod";

declare module "express-session" {
  interface SessionData {
    userId: number;
    userEmail: string;
  }
}

function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.session.userId) {
    return next();
  }
  return res.status(401).json({ message: "Unauthorized" });
}

function isScheduleActive(
  scheduleRules: { dayOfWeek: number; startTime: string; endTime: string }[],
  timezone: string = "Europe/London"
): boolean {
  if (scheduleRules.length === 0) {
    return true;
  }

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

  for (const rule of scheduleRules) {
    if (rule.dayOfWeek === currentDay) {
      if (currentTime >= rule.startTime && currentTime <= rule.endTime) {
        return true;
      }
    }
  }

  return false;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.use(
    session({
      secret: process.env.SESSION_SECRET || "reputly-display-secret-key-change-me",
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: process.env.NODE_ENV === "production",
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
      },
    })
  );

  await storage.seedAdminUser();

  app.post("/api/auth/login", async (req, res) => {
    try {
      const data = loginSchema.parse(req.body);
      const user = await storage.getUserByEmail(data.email);
      
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      const isValid = await bcrypt.compare(data.password, user.password);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      req.session.userId = user.id;
      req.session.userEmail = user.email;
      
      return res.json({ user: { email: user.email } });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data" });
      }
      console.error("Login error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Failed to logout" });
      }
      res.clearCookie("connect.sid");
      return res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    if (req.session.userId) {
      return res.json({ user: { email: req.session.userEmail } });
    }
    return res.status(401).json({ message: "Not authenticated" });
  });

  app.get("/api/dashboard", isAuthenticated, async (req, res) => {
    try {
      const allScreens = await storage.getAllScreens();
      const allMedia = await storage.getAllMedia();
      
      return res.json({
        totalScreens: allScreens.length,
        activeScreens: allScreens.filter(s => s.isActive).length,
        totalMedia: allMedia.length,
        screens: allScreens,
        media: allMedia,
      });
    } catch (error) {
      console.error("Dashboard error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/screens", isAuthenticated, async (req, res) => {
    try {
      const allScreens = await storage.getAllScreens();
      return res.json(allScreens);
    } catch (error) {
      console.error("Get screens error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/screens/:id", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const screen = await storage.getScreenWithMedia(id);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }
      
      return res.json(screen);
    } catch (error) {
      console.error("Get screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens", isAuthenticated, async (req, res) => {
    try {
      const data = insertScreenSchema.parse(req.body);
      const screen = await storage.createScreen(data);
      return res.status(201).json(screen);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Create screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:id", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const data = insertScreenSchema.partial().parse(req.body);
      const screen = await storage.updateScreen(id, data);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }
      
      return res.json(screen);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data" });
      }
      console.error("Update screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/screens/:id", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteScreen(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/screens/:id/media", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
      const { mediaIds } = req.body as { mediaIds: number[] };
      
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

  app.delete("/api/screens/:screenId/media/:mediaId", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      await storage.removeMediaFromScreen(screenId, mediaId);
      return res.status(204).send();
    } catch (error) {
      console.error("Remove media from screen error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/screens/:screenId/media/:mediaId/reorder", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.screenId);
      const mediaId = parseInt(req.params.mediaId);
      const { direction } = req.body as { direction: "up" | "down" };
      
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

  app.post("/api/screens/:id/schedule", isAuthenticated, async (req, res) => {
    try {
      const screenId = parseInt(req.params.id);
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

  app.delete("/api/screens/:screenId/schedule/:ruleId", isAuthenticated, async (req, res) => {
    try {
      const ruleId = parseInt(req.params.ruleId);
      await storage.deleteScheduleRule(ruleId);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete schedule rule error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/media", isAuthenticated, async (req, res) => {
    try {
      const allMedia = await storage.getAllMedia();
      return res.json(allMedia);
    } catch (error) {
      console.error("Get media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/media", isAuthenticated, async (req, res) => {
    try {
      const { uploadURL, filename, mimeType, size } = req.body;
      
      if (!uploadURL || !filename || !mimeType || !size) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
      const url = objectStorageService.getObjectURL(uploadURL);
      
      const mediaItem = await storage.createMedia({
        filenameOriginal: filename,
        objectPath,
        url,
        mimeType,
        sizeBytes: size,
      });
      
      return res.status(201).json(mediaItem);
    } catch (error) {
      console.error("Create media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete("/api/media/:id", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteMedia(id);
      return res.status(204).send();
    } catch (error) {
      console.error("Delete media error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/objects/upload", isAuthenticated, async (req, res) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      return res.json({ uploadURL });
    } catch (error) {
      console.error("Get upload URL error:", error);
      return res.status(500).json({ message: "Failed to get upload URL" });
    }
  });

  app.get("/objects/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  app.get("/public-objects/:filePath(*)", async (req, res) => {
    const filePath = req.params.filePath;
    const objectStorageService = new ObjectStorageService();
    try {
      const file = await objectStorageService.searchPublicObject(filePath);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }
      objectStorageService.downloadObject(file, res);
    } catch (error) {
      console.error("Error searching for public object:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/player-config/:token", async (req, res) => {
    try {
      const { token } = req.params;
      const screen = await storage.getScreenWithMediaByToken(token);
      
      if (!screen) {
        return res.status(404).json({ message: "Screen not found" });
      }

      const timezone = process.env.APP_TIMEZONE || "Europe/London";
      const scheduleActive = isScheduleActive(screen.scheduleRules, timezone);
      
      return res.json({
        screen: {
          id: screen.id,
          name: screen.name,
          token: screen.token,
          isActive: screen.isActive,
        },
        playlist: screen.playlist,
        scheduleRules: screen.scheduleRules,
        isScheduleActive: scheduleActive,
        timezone,
      });
    } catch (error) {
      console.error("Get player config error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  return httpServer;
}
