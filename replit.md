# Reputly Display - Digital Signage CMS

## Overview

Reputly Display is a cloud-based digital signage content management system (CMS) designed to manage screens, media files, and content scheduling for digital displays. The application enables administrators to upload media (images and videos), create and manage display screens, assign media to screens in custom playlists, and schedule content based on time and day of week. Each screen has a unique player URL that can be accessed via web browser or WebView on devices like Android boxes connected to digital displays.

The system is built as a modern SaaS application with a React-based admin dashboard and a fullscreen player interface for content display.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework & Build System:**
- React 18 with TypeScript for type safety
- Vite as the build tool and development server
- React Router (Wouter) for client-side routing
- Single-page application (SPA) architecture with server-rendered initial HTML

**UI Component System:**
- Radix UI primitives for accessible, unstyled components
- Tailwind CSS for utility-first styling with custom design tokens
- Shadcn/ui component library following the "New York" style variant
- Custom theming system supporting light/dark modes with CSS variables
- Design follows Linear/Notion-inspired clean utility patterns per design_guidelines.md

**State Management:**
- TanStack Query (React Query) for server state management and caching
- React Context API for authentication state and theme preferences
- Session-based authentication with context provider wrapping the app
- Form state managed via React Hook Form with Zod validation

**Key Frontend Features:**
- Protected routes requiring authentication
- Real-time content polling for player screens (60-second intervals)
- Custom file uploader component with progress tracking
- Responsive layouts with mobile-first Tailwind breakpoints
- Toast notifications for user feedback

### Backend Architecture

**Server Framework:**
- Express.js HTTP server with TypeScript
- Session-based authentication using express-session
- RESTful API design with JSON request/response format
- Request logging middleware for debugging and monitoring

**Authentication & Security:**
- bcrypt for password hashing
- Session-based auth with cookies (no JWT)
- Protected API endpoints via authentication middleware
- Single admin user model (designed for simple deployment)

**Database Layer:**
- Drizzle ORM for type-safe database queries
- PostgreSQL as the database (via Neon serverless driver)
- Schema-first approach with migrations in `/migrations` directory
- Database configuration in drizzle.config.ts

**Data Models:**
- **Organizations:** Multi-tenant workspaces (name, slug, timestamps)
- **Users:** Admin accounts with email/password credentials, role, organization assignment
- **Screens:** Display endpoints with unique tokens, active status, name/description, online status, rotation (0/90/180/270 degrees for portrait/landscape orientation)
- **Media:** Uploaded files with metadata (filename, URL, MIME type, size)
- **ScreenMedia:** Junction table linking screens to media with ordering
- **ScheduleRules:** Time-based scheduling (day of week, start/end times) for screens
- **ScreenMediaSchedules:** Time-based scheduling for individual media items within a screen's playlist (days of week array, start/end times, enabled flag)
- **PlaybackEvents:** Analytics tracking for media plays (screen, media, event type, duration)
- **ScreenStatusEvents:** Screen online/offline status change history

**API Design Patterns:**
- Resource-based endpoints (e.g., `/api/screens`, `/api/media`)
- Validation using Zod schemas shared between client and server
- Error handling with consistent JSON error responses
- HTTP status codes following REST conventions

### Cloud Storage Architecture

**Object Storage:**
- Cloudflare R2 for media file persistence (S3-compatible)
- R2 storage module in server/r2Storage.ts
- Integration via @aws-sdk/client-s3 SDK
- Public bucket with CDN for fast media delivery
- Files served publicly via R2 public URL (no signed URLs needed)

**Environment Variables Required:**
- R2_ACCOUNT_ID: Cloudflare account ID
- R2_ACCESS_KEY_ID: R2 API access key
- R2_SECRET_ACCESS_KEY: R2 API secret key
- R2_BUCKET: Bucket name (default: reputlytv)
- R2_PUBLIC_BASE_URL: Public CDN URL for media access

**Upload Flow:**
- Client uploads file via multipart form POST to /api/media/upload
- Backend uses Multer for file handling (memory storage, 100MB limit)
- Backend uploads to Cloudflare R2 via S3-compatible API
- Public URL stored in database for playback access
- Supported formats: MP4, PNG, JPG, JPEG, GIF, WebP, WebM, MOV

### Content Scheduling System

**Screen-Level Scheduling:**
- Time-based rules using day of week (0-6) and HH:MM time ranges
- Timezone-aware calculations (default: Europe/London)
- If no schedule rules exist, content is always active
- Player checks schedule before displaying content
- Schedule evaluation happens server-side during player config fetch

**Media-Level Scheduling:**
- Individual media items within a screen's playlist can have their own time windows
- Each media schedule has: days of week (array), start/end times, enabled toggle
- Multiple schedules can be added per media item
- Media without schedules plays whenever the screen is active
- Schedules are managed via MediaScheduleDialog in the screen detail page
- API endpoints: GET/POST/PATCH/DELETE /api/screens/:id/media/:mediaId/schedules

**Player Architecture:**
- Dedicated fullscreen player route (`/p/:token`) - short URL format
- Production domain: tv.reputly.ai (e.g., https://tv.reputly.ai/p/abc123)
- Polling-based configuration updates (60-second intervals)
- Automatic image rotation with 8-second display duration
- HTML5 video playback with auto-advance on completion
- Display rotation support: content is CSS-transformed based on screen rotation setting (0°/90°/180°/270°) for portrait or upside-down mounted displays
- Offline/error states with user-friendly messaging
- No authentication required for player endpoints (token-based access)
- Heartbeat system for real-time screen online/offline monitoring
- Analytics tracking for playback events (start, complete, skip)

### Multi-Tenant Architecture

**Organization-Based Isolation:**
- Each organization has its own isolated workspace
- Users are assigned to organizations with role-based access control
- All data (screens, media, playback events) scoped to organization
- Super-admin users (no organizationId) can manage all organizations

**Role-Based Access Control (RBAC):**
- Admin: Full access including user management
- Editor: Manage screens and media
- Viewer: Read-only access to screens and media

### Analytics System

**Playback Tracking:**
- Players report media start/complete events with duration
- Events stored with screen ID, media ID, and timestamp
- Data scoped by organization for tenant isolation

**Dashboard Metrics:**
- Total screens count with online/offline status
- Media library size
- Total and daily playback events
- Screen uptime percentage
- Top performing content (most played)

### Email System (SendGrid)

**Integration:**
- Uses Replit's SendGrid connector via `@replit/agent-integration-sendgrid`
- Credentials managed automatically by Replit integration
- Emails sent asynchronously to avoid blocking requests
- All templates use Reputly branding (green #00C46B)

**Lifecycle Email Templates:**
- **Welcome Email:** Sent on user registration with getting started CTA
- **Password Reset:** Secure token link (1-hour expiry) for password recovery
- **Subscription Confirmation:** Sent when Stripe subscription becomes active
- **Subscription Cancelled:** Notification with end date and reactivation CTA
- **Invoice Paid:** Receipt email with invoice number and amount
- **Payment Failed:** Alert with update payment method CTA
- **Account Closed:** Confirmation email after account deletion

**Email Service Pattern:**
```typescript
import { sendWelcomeEmail, sendPasswordResetEmail } from './emailService';
// Send asynchronously (don't await)
sendWelcomeEmail(email, name).catch(err => console.error('Email error:', err));
```

**Account Closure Flow:**
- Requires admin role and password confirmation
- Transactional data deletion (all-or-nothing)
- Stripe subscription cancelled after data deletion succeeds
- Session destroyed and confirmation email sent

### Development & Build Process

**Development Mode:**
- Vite dev server with HMR (Hot Module Replacement)
- Express backend with tsx for TypeScript execution
- Development overlay for runtime errors (Replit plugin)
- Auto-reload on file changes

**Production Build:**
- Client built via Vite to `dist/public`
- Server bundled via esbuild to `dist/index.cjs`
- Static file serving from built client assets
- Dependency bundling with selective externalization (allowlist approach)
- Single production bundle for deployment efficiency

### Styling & Design System

**Design Tokens:**
- CSS custom properties for theming (light/dark mode)
- Primary brand color: Reputly green (#00C46B / hsl(158 83% 38%))
- Neutral grays for backgrounds and text
- Consistent spacing scale (2, 4, 6, 8, 12, 16, 24px)
- Border radius tokens (sm: 3px, md: 6px, lg: 9px)

**Typography:**
- Inter/Manrope for headings (600-700 weight)
- Inter/System UI for body text (400-500 weight)
- Font scales defined in index.css with CSS variables

**Component Patterns:**
- Card-based layouts for content organization
- Sidebar navigation with active state indicators
- Dialog modals for forms and confirmations
- Dropdown menus for contextual actions
- Badge components for status indicators

## External Dependencies

**Cloud Services:**
- **Google Cloud Storage:** Media file storage and delivery
- **Neon Database:** Serverless PostgreSQL hosting
- **Replit Infrastructure:** Development environment and deployment platform

**Authentication:**
- express-session for session management
- bcryptjs for password hashing
- No external OAuth providers (manual login only)

**Frontend Libraries:**
- @tanstack/react-query: Server state management
- react-hook-form: Form handling and validation
- zod: Schema validation (shared between client/server)
- wouter: Lightweight routing
- lucide-react: Icon library

**UI Components:**
- @radix-ui/*: Accessible component primitives (20+ packages)
- class-variance-authority: Component variant management
- tailwindcss: Utility-first CSS framework

**Backend Libraries:**
- drizzle-orm: Type-safe ORM
- @neondatabase/serverless: PostgreSQL driver
- express: HTTP server framework
- nanoid: Unique ID generation for screen tokens

**Build Tools:**
- vite: Frontend build tool and dev server
- esbuild: Server-side bundling
- tsx: TypeScript execution for development
- drizzle-kit: Database migrations

**Development Tools:**
- @replit/vite-plugin-runtime-error-modal: Error overlay
- @replit/vite-plugin-cartographer: Code navigation
- @replit/vite-plugin-dev-banner: Development banner

## Android TV App

**Reputly TV (android/):**
- Kotlin-based WebView wrapper app for Fire TV, Android TV boxes, and tablets
- Package name: `ai.reputly.tv`
- Target URL: `https://tv.reputly.ai`
- Current version: 1.5.0 (versionCode 6)

**Features:**
- Fullscreen WebView without browser chrome
- Kiosk mode with immersive fullscreen
- Auto-start on device boot via BootReceiver
- Keep screen awake during playback
- Fire TV and Android TV compatible
- OTA update system with optional/forced update dialogs
- QR code pairing for easy screen linking

**OTA Update System:**
- `UpdateChecker` class checks `/api/app-version` on startup
- Optional updates show dismissable dialog with "Update Now" / "Later" options
- Force updates block app usage until update is installed
- FileProvider used for APK installation on Android 7+
- Admin page at `/admin/app-updates` for publishing new versions

**Custom Branding:**
- Launcher icons generated from `attached_assets/reputlyTV.png`
- Brand purple (#5B4CDB) used for adaptive icon background
- TV banner (320x180) for Fire TV launcher at `res/drawable/banner.png`
- All densities generated: mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi

**Asset Generation Workflow:**
```bash
# Source: attached_assets/reputlyTV.png
# Generate launcher icons (all densities)
convert SOURCE -resize 48x48 android/app/src/main/res/mipmap-mdpi/ic_launcher.png
convert SOURCE -resize 72x72 android/app/src/main/res/mipmap-hdpi/ic_launcher.png
convert SOURCE -resize 96x96 android/app/src/main/res/mipmap-xhdpi/ic_launcher.png
convert SOURCE -resize 144x144 android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png
convert SOURCE -resize 192x192 android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png

# Create TV banner (320x180)
convert -size 320x180 xc:'#5B4CDB' \( SOURCE -resize 140x140 \) -gravity center -composite banner.png
```

**Building:**
- Requires Android Studio or Gradle + Android SDK
- Build command: `./gradlew assembleRelease`
- Output: `app/build/outputs/apk/release/app-release.apk`
- See `android/README.md` for detailed build instructions

**CMS Integration:**
- Admin page at `/admin/reputly-tv` for APK downloads
- Admin page at `/admin/app-updates` for version management
- API endpoint `/api/reputly-tv/info` for APK metadata
- API endpoint `/api/app-version` for OTA update checks
- Download path: `/downloads/reputly-tv.apk`