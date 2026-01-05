# Design Guidelines: Exibit Digital Signage CMS

## Design Approach
**System:** Exibit-branded modern SaaS aesthetic with clean, utility-focused dashboard patterns inspired by Linear's clarity and Notion's content organization.

## Core Design Principles
- **Clean Utility**: Prioritize functionality and clarity over decorative elements
- **Data Visibility**: Information-dense layouts with clear visual hierarchy
- **Instant Recognition**: Consistent patterns across all admin screens
- **Zero-Friction Player**: Fullscreen, distraction-free content display

## Brand Identity

**Colors:**
- Primary Blue: #2563EB / blue-600 (CTAs, active states, primary actions)
- Accent Blue: #3B82F6 / blue-500 (hover states, links)
- Neutrals: White backgrounds (#fdfdfd), gray-50 for cards, gray-900 for headings, gray-500 for secondary text
- Status Colors: Red for errors/destructive, amber for warnings, green for online/success
- Gradients: Subtle blue-to-white backgrounds with blur effects for auth pages

**Typography:**
- Headings: Inter (700-900 weight / font-bold to font-black)
- Body: Inter (400-500 weight)
- Sizes: text-3xl font-black for page titles, text-lg for section headers, text-base for body
- Labels: text-xs font-bold uppercase tracking-widest for form labels

## Layout System

**Spacing Primitives:** Tailwind units of 2, 4, 6, 8, 12, 16, 24
- Component padding: p-4 to p-6
- Section spacing: gap-6 to gap-8
- Page margins: p-6 to p-8
- Card spacing: p-4 to p-6

**Grid Structure:**
- Dashboard: Sidebar (240px fixed) + Main content area
- Content max-width: max-w-7xl
- Cards: Grid layouts with grid-cols-1 md:grid-cols-2 lg:grid-cols-3

## Component Library

### Navigation
**Top Bar:**
- Fixed header with "ExiBit" logo/text (left)
- User email + logout button (right)
- Height: h-16, white bg with subtle bottom border
- Primary blue accent on logo (bg-blue-600)

**Sidebar:**
- Fixed left sidebar (240px)
- Navigation items: Screens, Media, Dashboard
- Active state: blue background (blue-600 with 10% opacity), blue accent
- Hover: subtle gray background with elevation
- Icons from Lucide React (outline style)

### Cards & Containers
- White background with shadow-lg
- Rounded corners: rounded-lg to rounded-2xl
- Border: border border-gray-100 or border-0 for clean look
- Hover state: shadow-xl transition, hover:-translate-y-1 for interactive cards

### Data Display

**Screen Cards:**
- Display: name (text-lg font-semibold), description (text-sm text-gray-600)
- Token badge: inline code-style with gray-100 background, monospace font
- Status indicator: green dot for active, gray for inactive
- Actions: Edit/Delete buttons (icon-only, ghost style)

**Media Grid:**
- 3-4 columns on desktop
- Thumbnail previews for images (object-cover, aspect-video)
- Video icon overlay for MP4s
- File info below: filename (truncated), size, upload date
- Checkbox for selection (top-left overlay)

**Schedule Rules List:**
- Table or card-based display
- Columns: Day, Start Time, End Time, Actions
- Day chips: rounded-full badges with subtle backgrounds
- Time in HH:MM format, gray-700 text

### Forms & Inputs

**Text Inputs:**
- Border: border-gray-200, rounded-xl
- Focus: ring-2 ring-blue-600, border-blue-600
- Height: h-12 for prominent inputs, h-10 for compact
- Padding: px-4

**Buttons:**
- Primary: bg-blue-600 hover:bg-blue-700, white text, rounded-2xl, px-6 py-3, shadow-xl shadow-blue-500/20
- Secondary: border border-gray-200, gray-700 text, white bg, rounded-xl
- Danger: red-600 bg for delete actions
- Ghost: transparent bg, hover elevation effect

**File Upload Zone:**
- Dashed border (border-2 border-dashed border-gray-300)
- Large dropzone area (min-h-48)
- Center-aligned icon + text
- Drag-over state: border-primary (blue-600), bg-blue-50
- File type/size limits clearly stated below

**Select/Dropdown:**
- Standard select styling matching inputs
- Multi-select for days: checkbox groups with label badges

### Player Interface

**Layout:**
- Fullscreen (w-screen h-screen)
- Zero chrome, zero padding
- Black background (#000000)

**Content Display:**
- Images: object-cover, w-full h-full
- Videos: w-full h-full, controls hidden
- Centered, scale to fill viewport

**Offline Message:**
- Centered white text on black bg
- text-2xl, simple message: "No scheduled content"
- Subtle pulsing fade animation (optional, minimal)

## Page-Specific Layouts

### Login/Register Pages
- Centered card (max-w-md)
- Gradient background: from-white to-blue-50/30 with blur effects
- Card: shadow-2xl border-0 bg-white/80 backdrop-blur-md
- Logo box: bg-blue-600 rounded-2xl shadow-lg shadow-blue-500/20
- Headings: text-3xl font-black text-gray-900 tracking-tight
- "Back to website" link in top-left corner
- Inter font family

### Dashboard Overview
- Stats cards in grid (2-3 columns)
- Each stat: large number (text-3xl), label below (text-sm)
- Icon for each stat (screen, media icons)
- Recent activity list below stats

### Screens Management
- Header: "Screens" title + "Add Screen" button (right-aligned)
- Grid of screen cards (2-3 columns)
- Each card shows player URL as copyable input
- Quick actions visible on hover

### Screen Detail
- Two-column layout: Screen info (left), Assigned media (right)
- Schedule rules in accordion or tabbed section below
- Drag-drop media reordering with visual handle icons
- Player URL prominently displayed with copy button

### Media Library
- Header with upload button
- Filter tabs: All, Images, Videos
- Thumbnail grid with consistent aspect ratios
- Upload modal: drag-drop zone, file list, progress bars

## Interaction Patterns

- **Hover States:** Subtle background color changes, shadow elevation
- **Loading States:** Spinner or skeleton screens (gray-200 pulse)
- **Confirmations:** Modal dialogs for destructive actions (delete screen/media)
- **Toasts:** Top-right notifications for success/error (4s auto-dismiss)
- **Drag-Drop:** Visual indicators (dashed lines, highlight zones)

## Responsive Behavior

- Sidebar collapses to hamburger menu on mobile (<768px)
- Grid columns stack to single column on mobile
- Form labels stack above inputs on mobile
- Player always fullscreen regardless of device

## Visual Hierarchy

- Page titles: Large, bold (text-3xl font-black), top of content area
- Section headers: Medium weight, with subtle bottom border
- Action buttons: Primary blue draws eye to key actions
- Secondary info: Smaller text, muted gray colors
- Status indicators: Color-coded dots/badges for quick scanning (green for online, gray for offline)

## Images & Media

**Admin Dashboard:**
- No hero images needed (utility-focused)
- Media thumbnails: actual uploaded content previews
- Empty states: Simple illustrations or icons with helpful text
- Icons: Heroicons throughout for consistency

**Player:**
- Content IS the visual - no additional imagery needed
- Focus entirely on displaying uploaded media files

This design system creates a professional, efficient admin experience while ensuring the player interface remains distraction-free for optimal digital signage display.