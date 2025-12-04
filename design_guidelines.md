# Design Guidelines: Reputly Digital Signage CMS

## Design Approach
**System:** Reputly-branded modern SaaS aesthetic with clean, utility-focused dashboard patterns inspired by Linear's clarity and Notion's content organization.

## Core Design Principles
- **Clean Utility**: Prioritize functionality and clarity over decorative elements
- **Data Visibility**: Information-dense layouts with clear visual hierarchy
- **Instant Recognition**: Consistent patterns across all admin screens
- **Zero-Friction Player**: Fullscreen, distraction-free content display

## Brand Identity

**Colors:**
- Primary Green: #00C46B (CTAs, active states, success indicators)
- Secondary Blue: #2563EB (links, info states)
- Neutrals: White backgrounds, slate/gray-100 for cards, gray-700 for text
- Status Colors: Red for errors, amber for warnings, green for active/success

**Typography:**
- Headings: Inter or Manrope (600-700 weight)
- Body: Inter or System UI (400-500 weight)
- Sizes: text-2xl for page titles, text-lg for section headers, text-base for body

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
- Fixed header with "Reputly Display" logo/text (left)
- User email + logout button (right)
- Height: h-16, white bg with subtle bottom border
- Primary green accent on logo

**Sidebar:**
- Fixed left sidebar (240px)
- Navigation items: Screens, Media, Dashboard
- Active state: green background (#00C46B with 10% opacity), green left border (4px)
- Hover: subtle gray background
- Icons from Heroicons (outline style)

### Cards & Containers
- White background with shadow-sm
- Rounded corners: rounded-lg
- Border: border border-gray-200
- Hover state: shadow-md transition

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
- Border: border-gray-300, rounded-md
- Focus: ring-2 ring-primary-green, border-primary-green
- Height: h-10
- Padding: px-3

**Buttons:**
- Primary: bg-primary-green, white text, rounded-md, px-4 py-2, shadow-sm
- Secondary: border border-gray-300, gray-700 text, white bg
- Danger: red-600 bg for delete actions
- Ghost: transparent bg, hover gray-100

**File Upload Zone:**
- Dashed border (border-2 border-dashed border-gray-300)
- Large dropzone area (min-h-48)
- Center-aligned icon + text
- Drag-over state: border-primary-green, bg-green-50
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

### Login Page
- Centered card (max-w-md)
- Vertical stack: Logo/title, form fields, submit button
- Clean white card on gray-50 background
- No distractions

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

- Page titles: Large, bold, top of content area
- Section headers: Medium weight, with subtle bottom border
- Action buttons: Primary green draws eye to key actions
- Secondary info: Smaller text, muted gray colors
- Status indicators: Color-coded dots/badges for quick scanning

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