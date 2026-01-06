import type { Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import type { StaffRole, AuthScope, AuditLogAction } from "@shared/schema";

declare module "express-session" {
  interface SessionData {
    userId: number;
    userEmail: string;
    userRole: string;
    organizationId: number | null;
    authScope?: AuthScope;
    staffRole?: StaffRole;
  }
}

export interface AdminRequest extends Request {
  staffUser?: {
    id: number;
    email: string;
    name: string | null;
    authScope: AuthScope;
    staffRole: StaffRole;
  };
}

function getClientIp(req: Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || 
         req.socket.remoteAddress || 
         'unknown';
}

export function requireStaff(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  
  if (req.session.authScope !== "staff") {
    return res.status(403).json({ message: "Staff access required" });
  }
  
  return next();
}

export function requireStaffRole(...allowedRoles: StaffRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    
    if (req.session.authScope !== "staff") {
      return res.status(403).json({ message: "Staff access required" });
    }
    
    const user = await storage.getUserById(req.session.userId);
    if (!user || user.authScope !== "staff" || !user.staffRole) {
      return res.status(403).json({ message: "Staff access required" });
    }
    
    if (!allowedRoles.includes(user.staffRole as StaffRole)) {
      return res.status(403).json({ message: "Insufficient permissions for this action" });
    }
    
    (req as AdminRequest).staffUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      authScope: user.authScope as AuthScope,
      staffRole: user.staffRole as StaffRole,
    };
    
    return next();
  };
}

export async function logAdminAction(
  req: Request,
  action: AuditLogAction,
  details?: {
    targetType?: string;
    targetId?: string;
    targetName?: string;
    organizationId?: number | null;
    metadata?: Record<string, any>;
  }
) {
  try {
    await storage.createAuditLog({
      action,
      actorUserId: req.session.userId || null,
      actorEmail: req.session.userEmail || null,
      targetType: details?.targetType,
      targetId: details?.targetId,
      targetName: details?.targetName,
      organizationId: details?.organizationId || null,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || null,
      metadata: details?.metadata ? JSON.stringify(details.metadata) : null,
    });
  } catch (e) {
    console.error('Failed to create admin audit log:', e);
  }
}

export const ROLE_PERMISSIONS: Record<StaffRole, string[]> = {
  SUPER_ADMIN: [
    "users.read", "users.write",
    "subscriptions.read", "subscriptions.write",
    "screens.read", "screens.write",
    "tickets.read", "tickets.write",
    "audit.read",
    "settings.read", "settings.write",
    "dashboard.read"
  ],
  BILLING_SUPPORT: [
    "users.read",
    "subscriptions.read", "subscriptions.write",
    "screens.read",
    "tickets.read", "tickets.write",
    "audit.read",
    "dashboard.read"
  ],
  SUPPORT_AGENT: [
    "users.read",
    "subscriptions.read",
    "screens.read", "screens.write",
    "tickets.read", "tickets.write",
    "audit.read",
    "dashboard.read"
  ],
};

export function hasPermission(role: StaffRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    
    if (req.session.authScope !== "staff") {
      return res.status(403).json({ message: "Staff access required" });
    }
    
    const user = await storage.getUserById(req.session.userId);
    if (!user || user.authScope !== "staff" || !user.staffRole) {
      return res.status(403).json({ message: "Staff access required" });
    }
    
    if (!hasPermission(user.staffRole as StaffRole, permission)) {
      return res.status(403).json({ message: "Insufficient permissions for this action" });
    }
    
    (req as AdminRequest).staffUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      authScope: user.authScope as AuthScope,
      staffRole: user.staffRole as StaffRole,
    };
    
    return next();
  };
}
