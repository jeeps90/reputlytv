# Exibit - Digital Signage CMS

## Overview

Exibit is a cloud-based digital signage Content Management System (CMS) that allows users to manage digital displays, media files, and content scheduling. It enables administrators to upload images and videos, create and manage screens, assign media to custom playlists, and schedule content based on time and day. Each screen has a unique player URL accessible via web browsers or WebView-enabled devices like Android boxes. The system is designed as a modern SaaS application featuring a React-based admin dashboard and a fullscreen player interface. The business vision is to provide an intuitive and powerful tool for digital signage management, offering market potential in various industries requiring dynamic content display.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX Decisions

The UI/UX follows a clean, Linear/Notion-inspired design with a focus on utility and accessibility. It utilizes Radix UI primitives for unstyled, accessible components and Tailwind CSS for utility-first styling with custom design tokens. Shadcn/ui component library is integrated, adhering to the "New York" style variant. The system supports custom theming with light/dark modes using CSS variables. Card-based layouts, sidebar navigation, dialog modals, dropdowns, and badges are common component patterns.

### Technical Implementations

The system is a Single-Page Application (SPA) built with React 18 and TypeScript, using Vite for development and bundling. Wouter handles client-side routing. State management relies on TanStack Query for server state and caching, and React Context API for authentication and theme preferences. Form state is managed with React Hook Form and Zod validation. The backend is an Express.js HTTP server with TypeScript, implementing a RESTful API and session-based authentication using `express-session`. Drizzle ORM is used for type-safe database interactions with PostgreSQL.

### Feature Specifications

- **Admin Dashboard:** Allows management of screens, media, playlists, and schedules. Features custom file upload with progress tracking and toast notifications.
- **Player Interface:** A dedicated fullscreen player route (`/p/:token`) for content display, featuring polling-based configuration updates, automatic image rotation, HTML5 video playback, and display rotation support. Includes a heartbeat system for online/offline monitoring and analytics tracking.
- **Display Duration Control:** Each image in a playlist can have its own display duration (5s to 5m), configurable from the screen detail page. Videos play for their full length automatically.
- **Document Support (PDF/PowerPoint):** Upload PDF and PowerPoint files that are automatically converted to image slideshows for display. Server-side conversion using pdf-to-img and LibreOffice (for PPT→PDF). Max 50 pages, 100MB limit. Each slide uses the document's configurable slide duration (5s-5m). Child slides are hidden from the media library but automatically expanded in playlists for playback.
  - **PPTX Processing Observability**: Comprehensive lifecycle logging with structured JSON events at every stage (PROCESSING_STARTED, DOWNLOAD_*, CONVERSION_*, TIMEOUT_TRIGGERED, CONVERSION_COMPLETED/FAILED). Logs include mediaId, filename, extension, mimeType, fileSize, storageBackend, and elapsedMs.
  - **Hard Timeout**: 60-second timeout for PPTX→PDF conversion via LibreOffice. Process is killed if exceeded, status set to "failed" with user-friendly error message.
  - **LibreOffice Detection**: Checks if LibreOffice is available before attempting PPTX conversion. Fails fast with clear error if not installed.
  - **Processing Stage Tracking**: Media table includes `processingStage` and `processingStartedAt` fields for admin debugging visibility.
- **Scrolling Ticker**: Per-screen scrolling text ticker at the bottom of the player display. Configurable from screen detail page with enable/disable toggle and custom text. Respects screen rotation settings (portrait/landscape).
- **Content Scheduling:** Supports both screen-level and media-level scheduling with time-based rules, day-of-week selections, and start/end times. Timezone-aware calculations are performed server-side.
- **Multi-Tenancy:** Organization-based isolation for data and user access, with role-based access control (Admin, Editor, Viewer).
- **Subscription Model (No Free Trial):** Subscriptions start immediately upon payment with no trial period. All marketing and onboarding messaging emphasizes "Instant Activation" and "Get Started Today" rather than free trial language. Stripe checkout creates subscriptions without trial_period_days.
- **Analytics:** Tracks playback events (start, complete, duration) and screen status, providing dashboard metrics like total screens, media library size, playback events, and top-performing content.
- **Email System:** Integration with SendGrid for transactional emails (welcome, password reset, subscription notifications) with Exibit branding.
- **Android TV App (v2.0.0 - Offline-First):** A Kotlin-based native media player for Android TV and HK1 RBOX devices. Features an offline-first architecture that downloads and stores content locally for reliable playback without internet dependency. Key features include:
  - **Offline-First Playback**: All media downloaded and played from local storage using ExoPlayer (native video) and ImageView (images)
  - **SQLite Local Database**: Room database stores screen config, playlist, media metadata, schedules, and sync status
  - **Background Sync**: WorkManager-based sync worker runs on launch, periodically, and when connectivity is restored
  - **Storage Hygiene**: Automatic cleanup of orphaned/expired media, 70% storage cap enforcement, media lifecycle tracking (last_used_at, checksums)
  - **Device Heartbeat**: Periodic status reporting (storage usage, playback status, sync status) to CMS
  - **Diagnostics Mode**: Hidden admin menu shows storage usage, sync status, media count, app version
  - **OTA updates**: Over-the-air APK updates via CMS backend with version tracking, gradual rollout (0-100%), and SHA-256 checksum verification
  - **Admin access**: PIN-protected admin menu via 5-second BACK long-press or secret key sequence
  - **HK1 RBOX Optimized**: Hardware acceleration enabled, boot receiver active, no Fire TV-specific workarounds

#### OTA System Architecture

The OTA (Over-The-Air) update system provides enterprise-grade app updates:

- **Kill Switch Priority**: 1) ENV `FEATURE_TV_OTA_UPDATES=false` (hard stop) → 2) Admin toggle → 3) Rollout %
- **Response Format**: `{ latestVersionCode, versionName, apkUrl, checksum: "sha256:<hex>", mandatory, releaseNotes }`
- **Rollout Logic**: Deterministic MD5-based hash bucketing: `hash(screenId) % 100 < rolloutPercentage`
- **Default State**: OTA disabled, rollout 0%. Enable only after keystore verification and test screen validation.
- **Logging**: All OTA decisions logged to `app_update_events`, `screen_logs`, and console with full context.

**CRITICAL - Keystore Requirements:**
> This keystore signs all Exibit TV APKs. Losing it permanently breaks OTA for all deployed devices.
> - All APK builds (current and future) MUST use the same keystore
> - Never regenerate or rotate signing keys
> - Store keystore backup in secure, offline location
> - Document keystore: filename, alias, password location

### System Design Choices

- **Database:** PostgreSQL via Neon serverless driver with Drizzle ORM for schema management and type safety.
- **Cloud Storage:** Cloudflare R2 (S3-compatible) for media file persistence and delivery, integrated via `@aws-sdk/client-s3`.
- **Authentication:** Session-based authentication with `express-session` and `bcrypt` for password hashing. No JWTs or external OAuth.
- **API Design:** RESTful API with resource-based endpoints, Zod for shared client/server validation, and consistent JSON error responses.
- **Development & Build:** Vite for frontend development and building, `esbuild` for server-side bundling, and `tsx` for TypeScript execution in development.

## External Dependencies

### Cloud Services

-   **Cloudflare R2:** Object storage for media files (S3-compatible).
-   **Neon Database:** Serverless PostgreSQL hosting.
-   **Replit Infrastructure:** Development environment and deployment platform.
-   **SendGrid:** Email delivery service (via Replit's connector).

### Frontend Libraries

-   `@tanstack/react-query`: Server state management and caching.
-   `react-hook-form`: Form handling and validation.
-   `zod`: Schema validation (shared between client and server).
-   `wouter`: Lightweight client-side router.
-   `lucide-react`: Icon library.
-   `@radix-ui/*`: Accessible UI component primitives.
-   `class-variance-authority`: Component variant management.
-   `tailwindcss`: Utility-first CSS framework.

### Backend Libraries

-   `drizzle-orm`: Type-safe ORM for database interactions.
-   `@neondatabase/serverless`: PostgreSQL driver for Neon.
-   `express`: HTTP server framework.
-   `express-session`: Session management middleware.
-   `bcryptjs`: Password hashing.
-   `nanoid`: Unique ID generation.
-   `multer`: Middleware for handling `multipart/form-data`.
-   `pdf-to-img`: Converts PDF pages to images for document slideshow support.

### Build and Development Tools

-   `vite`: Frontend build tool and development server.
-   `esbuild`: Server-side JavaScript bundler.
-   `tsx`: TypeScript execution for development.
-   `drizzle-kit`: Database migration tool.
-   `@replit/vite-plugin-runtime-error-modal`: Replit-specific error overlay.
-   `@replit/vite-plugin-cartographer`: Code navigation for Replit.
-   `@replit/vite-plugin-dev-banner`: Development banner for Replit.

## Landing Page Integration

The public marketing landing page is sourced from a separate GitHub repository and served as static content.

### Architecture

- **Source Repository:** https://github.com/jeeps90/exibit
- **Local Directory:** `/landing` (cloned from GitHub)
- **Built Assets:** `/landing/dist`
- **Served At:** Root domain `/`

### Routing Structure

| Route | Target | Description |
|-------|--------|-------------|
| `/` | Landing page (landing/dist) | Public marketing site |
| `/app` | React CMS Dashboard | Main application entry |
| `/app/login` | Login page | Authentication |
| `/app/signup` | Registration page | New user signup |
| `/app/subscribe` | Subscription page | Stripe checkout |
| `/api/*` | Express API | Backend endpoints |
| `/p/:token` | Player page | Fullscreen content display |
| `/admin` | Internal Admin Panel | Staff management interface |
| `/admin/login` | Admin Login | Staff authentication |

## Internal Admin Panel

A separate internal admin panel for managing users, subscriptions, screens, and support tickets with role-based access control.

### Admin Roles (RBAC)

| Role | Permissions |
|------|-------------|
| SUPER_ADMIN | Full access to all admin sections including settings |
| SUPPORT_AGENT | View users (read-only), view subscriptions (read-only), manage screens, manage tickets, view audit logs |
| BILLING_SUPPORT | Same as SUPPORT_AGENT + pause/resume subscriptions |

### Admin Routes

- `/admin/login` - Staff authentication
- `/admin` - Dashboard with stats (users, screens, subscriptions, MRR)
- `/admin/users` - Customer users management
- `/admin/users/:id` - User detail (overview, subscriptions, screens, support)
- `/admin/subscriptions` - Subscription management with pause/resume
- `/admin/screens` - All screens across organizations
- `/admin/screens/:id` - Screen detail with force sync, disable/enable actions
- `/admin/tickets` - Support ticket management
- `/admin/tickets/:id` - Ticket detail with reply and internal notes
- `/admin/audit-logs` - Activity and audit log viewer
- `/admin/settings` - Admin settings (SUPER_ADMIN only)

### Admin API Endpoints

All admin endpoints are under `/api/admin/*` and require staff authentication:
- `POST /api/admin/login` - Staff login
- `GET /api/admin/me` - Current staff user info
- `GET /api/admin/dashboard` - Dashboard statistics
- `GET /api/admin/users` - List users with filters
- `GET /api/admin/subscriptions` - List subscriptions
- `POST /api/admin/subscriptions/:orgId/pause` - Pause subscription
- `POST /api/admin/subscriptions/:orgId/resume` - Resume subscription
- `GET /api/admin/screens` - List all screens
- `POST /api/admin/screens/:id/force-sync` - Request device sync
- `POST /api/admin/screens/:id/disable` - Disable screen
- `POST /api/admin/screens/:id/enable` - Enable screen
- `GET /api/admin/tickets` - List support tickets
- `PATCH /api/admin/tickets/:id` - Update ticket
- `POST /api/admin/tickets/:id/reply` - Reply to ticket
- `GET /api/admin/audit-logs` - View audit logs

### Creating Admin Users

Admin users are created in the database with `auth_scope = 'staff'` and appropriate `staff_role`:
```sql
INSERT INTO users (email, password, name, role, auth_scope, staff_role, email_verified)
VALUES ('admin@example.com', '<bcrypt_hash>', 'Admin User', 'admin', 'staff', 'SUPER_ADMIN', true);
```

### Updating the Landing Page

To update the landing page from GitHub:
```bash
cd landing
git pull origin main
npx vite build --outDir dist
```

### Auth & Subscription Handoff

Landing page buttons redirect to the CMS app:
- "Sign In" → `/app/login`
- "Get Started" / "Create Account" → `/app/signup`
- "Subscribe" / "Start Trial" → `/app/signup`

No Stripe logic exists in the landing page; all payment flows go through the CMS.