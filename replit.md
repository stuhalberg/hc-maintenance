# Heaven's Cabins - Maintenance Manager

## Overview
Heaven's Cabins is a web-based maintenance management system designed for a luxury short-term rental property manager. The project's core purpose is to modernize and streamline maintenance operations, transitioning from an Excel-based system to a full-stack web application. Key capabilities include managing cabin information, tracking maintenance logs (both active and completed), scheduling and monitoring recurring maintenance tasks, handling booking data, and providing tools for data validation and user management. The system aims to enhance efficiency, provide clear visibility into property status, and improve communication among maintenance personnel.

## User Preferences
I prefer clear and concise communication.
I like an iterative development approach with regular updates.
Please ask for my confirmation before implementing major architectural changes or feature removals.
When making changes, prioritize security and data integrity.
Ensure the application is highly performant and user-friendly.

## System Architecture

### UI/UX Decisions
The application features a responsive design optimized for both desktop and mobile, using TailwindCSS and shadcn/ui. It employs a light mode theme with a color palette derived from the Heaven's Cabins brand, utilizing Inter font. Mobile-specific enhancements include a bottom navigation bar, floating action buttons, mobile filter panels, pull-to-refresh functionality, and card-based mobile views for all five table pages. On mobile (< 768px), tables are replaced with compact card layouts using the reusable `MobileCard` component (`client/src/components/mobile-card.tsx`). Each card shows a title, subtitle, color-coded badges, detail rows, and action menus. Search bars are always visible on mobile, with filters accessible via bottom-sheet `MobileFilterPanel`. Maintenance Log and Weekly View support card-level selection checkboxes with Select All and bulk actions (Edit, Complete, Delete). Desktop tables remain unchanged. Core UI components like forms adapt to mobile screens, with dialogues going full-screen on smaller devices.

Mobile card enhancements:
- **Layout**: Badges (Priority, Status) positioned on the right side of the card header; Notes preview shown in details section
- **Tap-to-view**: Tapping a card opens a detail dialog/sheet showing ALL fields without truncation (full task, notes, photos, dates, etc.)
- **Sort controls**: Sort controls merged into "Filter & Sort" panel on all mobile pages (no standalone sort controls)
- **Maintenance Log mobile**: Includes Escalate in 3-dot menu, inline Assigned checkbox, and notes preview on each card
- **Cabin Compass detail**: Uses bottom Sheet instead of Dialog for better read-only data display
- **Bottom nav**: Blue background (`#1e3a5f`), white icons/text, gold/brown (`#9a7352`) active state
- **Top header**: Hidden on mobile (sidebar accessible via "More" in bottom nav)
- **Scroll-to-top FAB**: Appears after scrolling 300px, positioned above bottom nav, mobile only
- **Admin pages mobile**: User Admin, Data Validation, Email Notifications, Audit Logs, App Documentation all use card layouts on mobile instead of tables
- **Completed Maintenance**: Filter uses "Completed By" field (not "Assigned To"); mobile cards show only Completed By tag
- **Reservation Grid mobile**: All filters consolidated into single "Filters" button; compact cell sizes and abbreviated labels
- **Bookings mobile**: Column selector, Clear Data, Import Data hidden on mobile; only Filters and Export visible
- **Dashboard popups**: Show "Cabin Name - Cabin ID" format with status info and "Back to Dashboard" button

### Technical Implementations
The system is built with a React, TypeScript, Vite frontend, an Express.js, TypeScript backend, and a PostgreSQL database utilizing Drizzle ORM. Routing is managed by `wouter`, and state management uses `@tanstack/react-query`.

### Feature Specifications
- **Dashboard**: Provides an at-a-glance view of urgent tasks, overdue items, and recent activity.
- **Cabin Compass**: A dynamic table showing cabin availability and status over a 10-day period, with turn logic derived from booking data and color-coded statuses.
- **Maintenance Log**: Manages active maintenance tasks with inline editing, filtering, sorting, CSV export, and a "Mark Complete" workflow including photo uploads.
- **Completed Maintenance**: An archive of completed tasks with search, filter, and export functionalities.
- **Recurring Maintenance**: Manages predefined recurring tasks linked to cabins, with Outlook-style dynamic scheduling and tracking of completion dates. **Recurrence Patterns**: Each recurring task uses a `RecurrencePattern` JSON object (stored as text in `recurrence_pattern` column) supporting Daily, Weekly, Monthly, and Yearly patterns with configurable intervals. Examples: "Every 14 days", "Every Monday", "1st Monday every 3 months", "January 1st every year", "Every other year on March 15". Shared utility in `shared/recurrence.ts` provides `getNextDueDate()`, `describePattern()`, `parseRecurrencePattern()` functions used by both frontend and backend. Legacy `recurrDays` integer column is preserved for backward compatibility — `parseRecurrencePattern()` falls back to it when no pattern JSON exists. When a Recurring-type task is completed (single or bulk) from Maintenance Log or Weekly View, the corresponding Recurring Maintenance item's Last Done date is automatically updated, keeping Next Due accurate without manual sync. **Automated Daily Check**: A server-side scheduler (`server/index.ts`) runs `runRecurringTaskCreation()` on startup and daily at 6 AM ET, checking for due recurring tasks using `getNextDueDate()` and creating maintenance log entries. Results are stored in `app_settings` (key: `recurring_auto_run_last`). If tasks are created, a `recurring_tasks_auto_created` email trigger fires with a summary (uses `{{createdCount}}` template var).
- **Weekly View**: Generates a 7-day task list based on cabin availability and open maintenance items, tailored for daily maintenance planning.
- **Bookings**: A searchable, paginated table for reservation data, supporting CSV/Excel re-import and displaying last import timestamps.
- **Reservation Grid** (route: `/reservation-grid`): A Gantt-style calendar grid showing cabin bookings across a configurable date range. Cabins listed vertically with unit code/name, dates displayed horizontally with month/day-of-week/day headers. Cells are color-coded by booking type (Reservation=green, Maintenance=purple, Housekeeping=blue, Other=yellow, Open=clear). Booking block edges use angled clip-path for visual distinction. Light vertical gridlines separate each day column. Features include search/filter cabins, sort by name/code, multi-select month picker (18 months from current, defaults to current+2), interactive hover tooltips (fixed positioning, z-[10000], pointer-events-auto with delayed dismiss) showing booking details, column hover highlighting (CSS-driven via injected `<style>` tag + `data-col` attributes for performance), availability date range filter with "Include Blocked" checkbox (filters cabins open for date range), and placeholder MultiSelectFilter controls for Occupancy (1-20), Bedrooms (1-10), Bathrooms (1-10) (UI-only, non-functional pending data). Available to Admin and Super User roles.
- **Cabin Info**: An encyclopedia-style page for viewing detailed cabin information organized by category and field. Three views: By Cabin (one card per category with field/value rows), By Category (table with all cabins and one column per field), By Field (simple cabin-value table for a specific field). Data stored in `cabin_info` table with 3,640+ rows across 10 categories and ~70 fields. Admin-only access. **Structure Management**: Admins can add/rename categories and fields, and toggle Active/Inactive status via "Manage Structure" dialog. The `cabin_info` table has a `status` column (Active/Inactive) for soft-delete; only Active items display in views. Adding a new category or field auto-populates rows for all cabins.
- **Data Validation**: Administrative interface for managing dropdown values (e.g., people, priorities, statuses) used throughout the application.
- **Guest Feedback**: Public-facing checkout feedback form accessible via QR code without login. URL pattern: `/feedback/:slug` (e.g., `/feedback/truly-heaven`). Guests rate 4 categories (Cleanliness, Supplies Quality, Physical Condition, Furnishings Condition) on a 0-5 scale and leave optional comments. Data stored in `guest_feedback` table. Public API: `GET /api/public/cabins/:slug`, `POST /api/public/feedback`. Page renders outside the authenticated app layout (no sidebar/nav).
- **App Documentation**: An in-app reference guide for users, covering application features, workflows, and data fields.
- **Policies & Procedures**: A comprehensive internal reference document stored in the database (`policy_sections` table). 15+ sections organized into 3 categories (Reservations, Operations, Procedures) covering reservation workflows, cancelation policies, payment processing, guest communication templates, maintenance troubleshooting, vendor lists, and more. Content stored as structured JSON blocks (paragraph, heading, steps, bullets, callout, policy-box, template, grid) rendered with native Tailwind/shadcn styling. Features a sidebar table of contents with scroll-spy, search filtering, and block-based rendering. **Admin Editing**: Administrators can edit sections via form-based block editor (no raw HTML) with block reordering (up/down arrows), editable section titles, add new sections (with category picker), and delete sections (with confirmation). All other authenticated users have read-only access. API: GET/POST/PATCH/DELETE on `/api/policies`.
- **Deep Cleaning**: Tracks deep cleans (twice/year, multi-day), hot tub washes (once/year), and window cleans (once/year) for all 51 cabins. Main scheduling table with sortable columns, search, status badges (Not Scheduled=red, Blocked in VRBO=yellow, Scheduled=green), inline editing via dialog, and "Mark Complete" workflow that records to completed_cleans history. Completed cleans history table below with search, sortable, and delete capability. Data seeded from Excel on startup. Tables: `deep_cleans` (scheduling/status), `completed_cleans` (history). Available to Admin and Super User roles. Route: `/deep-cleaning`.
- **HeavenChat (AI Assistant)**: An admin-only chat interface powered by OpenAI GPT-4o-mini, capable of generating SQL queries for data insights and answering questions based on embedded company knowledge.

### System Design Choices
- **Database Schema**: Key tables include `cabins`, `cabin_info`, `maintenance_logs`, `recurring_maintenance`, `bookings`, `app_users`, `audit_logs`, `app_settings`, and various validation tables for configurable data.
- **Authentication & Authorization**: Database-backed user authentication with bcrypt for password hashing. Two roles (Administrator and User) enforce granular access control, with specific UI/route restrictions for "User" roles. Admin users can "View as" other users to test restricted views.
- **API Design**: A comprehensive set of RESTful API endpoints handles CRUD operations for all entities, along with specialized endpoints for booking imports, audit logs, and AI chat.
- **Email Notifications**: An integrated system using AgentMail to send automated notifications for various maintenance task triggers (escalation, assignment, completion, creation, recurring tasks auto-created), with configurable rules and recipient types.

## External Dependencies
- **PostgreSQL**: Relational database for all application data.
- **OpenAI GPT-4o-mini**: Used by the HeavenChat AI Assistant for natural language processing and dynamic SQL generation.
- **AgentMail**: Replit-native email service for sending automated email notifications.