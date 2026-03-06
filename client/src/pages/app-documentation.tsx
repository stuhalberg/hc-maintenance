import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ChevronRight,
  Wrench,
  CheckCircle2,
  RefreshCw,
  Compass,
  CalendarDays,
  Home,
  FileSpreadsheet,
  Database,
  Users,
  FileText,
  Shield,
  Camera,
  Download,
  Upload,
  Filter,
  ArrowUpDown,
  Bot,
  Bell,
  Columns,
  Smartphone,
  ListChecks,
} from "lucide-react";
import type { Cabin, ValidationItem } from "@shared/schema";

interface DocSectionProps {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function DocSection({ title, icon, children, defaultOpen = false }: DocSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex items-center gap-2 w-full text-left py-2 px-2 md:px-3 rounded-md hover:bg-muted/50 transition-colors" data-testid={`doc-section-${title.toLowerCase().replace(/\s+/g, "-")}`}>
        <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform flex-shrink-0 ${open ? "rotate-90" : ""}`} />
        {icon && <span className="flex-shrink-0">{icon}</span>}
        <span className="font-semibold text-xs md:text-sm break-words">{title}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="pl-6 md:pl-9 pr-2 md:pr-3 pb-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

function FieldTable({ fields }: { fields: { name: string; description: string; type?: string }[] }) {
  return (
    <div className="border rounded-md overflow-x-auto mt-2 mb-3">
      <table className="w-full text-xs md:text-xs text-sm md:text-xs">
        <thead>
          <tr className="bg-muted/50">
            <th className="text-left px-2 md:px-3 py-1.5 font-medium w-24 md:w-[140px]">Field</th>
            {fields.some((f) => f.type) && <th className="text-left px-2 md:px-3 py-1.5 font-medium w-20 md:w-[100px]">Type</th>}
            <th className="text-left px-2 md:px-3 py-1.5 font-medium min-w-[200px] md:min-w-0">Description</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f, i) => (
            <tr key={i} className={i % 2 === 0 ? "" : "bg-muted/30"}>
              <td className="px-2 md:px-3 py-1.5 font-mono text-[10px] md:text-[11px]">{f.name}</td>
              {fields.some((ff) => ff.type) && <td className="px-2 md:px-3 py-1.5 text-muted-foreground text-[10px]">{f.type || ""}</td>}
              <td className="px-2 md:px-3 py-1.5 text-xs md:text-xs">{f.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Paragraph({ children }: { children: React.ReactNode }) {
  return <p className="text-xs md:text-xs text-muted-foreground leading-relaxed mt-1.5 mb-2 break-words">{children}</p>;
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h4 className="text-xs md:text-sm font-semibold mt-3 mb-1 break-words">{children}</h4>;
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc list-inside text-xs md:text-xs text-muted-foreground space-y-0.5 mt-1 mb-2 ml-1">
      {items.map((item, i) => (
        <li key={i} className="break-words">{item}</li>
      ))}
    </ul>
  );
}

export default function AppDocumentationPage() {
  const { data: cabins = [] } = useQuery<Cabin[]>({ queryKey: ["/api/cabins"] });
  const { data: people = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/people"] });
  const { data: priorities = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/priorities"] });
  const { data: maintStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/maint-statuses"] });
  const { data: recurringStatuses = [] } = useQuery<ValidationItem[]>({ queryKey: ["/api/validation/recurring-statuses"] });

  const cabinCount = cabins.length;
  const peopleNames = people.map((p) => p.name);
  const priorityNames = priorities.map((p) => p.name);
  const maintStatusNames = maintStatuses.map((s) => s.name);
  const recurringStatusNames = recurringStatuses.map((s) => s.name);

  return (
    <div className="w-full p-3 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-lg md:text-2xl font-bold tracking-tight" data-testid="text-doc-title">App Documentation</h1>
        <p className="text-xs md:text-xs text-muted-foreground mt-1">
          Comprehensive reference guide for the Heaven's Cabins Maintenance Manager application.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Overview</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-2 p-3 md:p-6">
          <p>
            The Heaven's Cabins Maintenance Manager is a web-based system for managing maintenance operations across {cabinCount} short-term rental properties in Gatlinburg, TN. It replaces a legacy Excel spreadsheet with VBA macros, providing a modern, multi-user interface for tracking maintenance tasks, recurring work, bookings, and property status.
          </p>
          <span className="block">
            The application supports role-based access control with two roles: <Badge variant="outline" className="text-[10px] px-1.5 py-0">Administrator</Badge> and <Badge variant="outline" className="text-[10px] px-1.5 py-0">User</Badge>. Administrators have full access to all pages and settings. Users have access to maintenance operations but cannot view Bookings, Data Validation, or Audit Logs.
          </span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Pages</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 pt-0 p-3 md:p-6">

          <DocSection title="Maintenance Log" icon={<Wrench className="w-4 h-4 text-muted-foreground" />} defaultOpen>
            <Paragraph>
              The primary workspace for tracking active maintenance items. Each row represents a task that needs attention on a specific cabin. Items remain here until marked as complete, at which point they move to the Completed Maintenance archive.
            </Paragraph>
            <SubHeading>Data Fields</SubHeading>
            <FieldTable fields={[
              { name: "Cabin", description: "The unit ID of the cabin (e.g., HC-001)" },
              { name: "Name", description: "The cabin's display name" },
              { name: "Task", description: "Description of the maintenance work needed. Truncated in the table — click to view full text." },
              { name: "Notes", description: "Additional context or instructions. Truncated in the table — click to view full text." },
              { name: "Assigned", description: `The person responsible for the task. Options: ${peopleNames.join(", ") || "loading..."}.` },
              { name: "Priority", description: `Urgency level: ${priorityNames.join(", ") || "loading..."}.` },
              { name: "Status", description: `Current state: ${maintStatusNames.filter((s) => s !== "Complete").join(", ") || "loading..."}.` },
              { name: "Type", description: "Either Recurring or Non-Recurring. Non-Recurring is the default for manually created items." },
              { name: "Log Date", description: "The date the maintenance item was logged." },
              { name: "Photos", description: "Attached photo count. Click the camera icon to view photos in a fullscreen viewer with navigation." },
            ]} />
            <SubHeading>Features</SubHeading>
            <BulletList items={[
              "Search bar filters across cabin ID, name, task, and notes",
              "Multi-select filters for Cabins (searchable), Priorities, Statuses, and People",
              "Date filter for Log Date",
              "All columns are sortable by clicking the column header",
              "Column visibility toggle to show/hide specific columns",
              "Resizable columns by dragging column header edges (double-click to reset width)",
              "Export dialog with options for visible or all columns, filtered or all data",
              "New Item button creates a maintenance entry with default values (Assigned: Josh, Priority: High, Status: New)",
              "Edit via the ellipsis menu on each row",
              "Delete via the ellipsis menu with a confirmation dialog",
              "Escalate option in the ellipsis menu to quickly set status to Escalated",
            ]} />
            <SubHeading>Bulk Actions</SubHeading>
            <Paragraph>
              Use the checkboxes on each row (or the header checkbox to select all) to select multiple items. When items are selected, bulk action buttons appear:
            </Paragraph>
            <BulletList items={[
              "Bulk Edit: Change Person, Assigned, Priority, Status, Notes, or Comment for all selected items at once. Only fields you modify are updated; others remain unchanged.",
              "Bulk Complete: Mark all selected items as complete with a single Completed Date and Completed By.",
              "Bulk Delete: Delete all selected items with a confirmation dialog.",
            ]} />
            <SubHeading>Need to Order / Ordered Status & Order Items</SubHeading>
            <Paragraph>
              When a maintenance item's status is set to "Need to Order" or "Ordered", a special Order Items section appears in the edit form. This allows tracking individual items that need to be ordered as a checklist. Each order item can be marked as received/completed. A progress indicator (e.g., "2/3") shows in the table. Items with incomplete order items cannot be marked as Complete until all order items are checked off.
            </Paragraph>
            <SubHeading>Mark Complete Workflow</SubHeading>
            <Paragraph>
              Select "Mark Complete" from the row's ellipsis menu to open a dialog. Fill in the Completed Date (defaults to today), Completed By (select from people list), optionally update Notes and Comment, and attach photos. The item's status changes to Complete and it moves to the Completed Maintenance page. If the item has a "Need to Order" or "Ordered" status with incomplete order items, the complete action is blocked until all items are checked off.
            </Paragraph>
          </DocSection>

          <DocSection title="Completed Maintenance" icon={<CheckCircle2 className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Archive of all maintenance items that have been marked as complete. Provides a historical record of work done, including who completed it and when.
            </Paragraph>
            <SubHeading>Data Fields</SubHeading>
            <FieldTable fields={[
              { name: "Cabin", description: "The unit ID of the cabin" },
              { name: "Name", description: "The cabin's display name" },
              { name: "Task", description: "Description of the completed maintenance work" },
              { name: "Notes", description: "Additional context or instructions" },
              { name: "Type", description: "Recurring or Non-Recurring" },
              { name: "Completed By", description: "The person who completed the task" },
              { name: "Completed Date", description: "The date the task was marked complete" },
              { name: "Photos", description: "Any photos attached during completion" },
            ]} />

            <SubHeading>Features</SubHeading>
            <BulletList items={[
              "Searchable and filterable by cabin, date range, person, priority, and type",
              "All columns are sortable",
              "Column visibility toggle and resizable columns",
              "Export dialog with options for visible or all columns, filtered or all data",
              "Click any row to view full details in a detail dialog",
              "Edit or delete items via the ellipsis menu",
              "Bulk select with checkboxes for bulk edit or bulk delete",
            ]} />
          </DocSection>

          <DocSection title="Recurring Maintenance" icon={<RefreshCw className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Manages scheduled, repeating maintenance tasks for cabins. Each recurring item links a cabin to a task template (defined in Data Validation), creating a schedule based on frequency in days.
            </Paragraph>
            <SubHeading>Data Fields</SubHeading>
            <FieldTable fields={[
              { name: "Cabin", description: "The cabin this recurring task applies to" },
              { name: "Task", description: "The task name from the linked recurring task template (read-only)" },
              { name: "Frequency", description: "How often the task recurs, in days. Pulled from the task template (read-only)." },
              { name: "Assigned", description: `Person responsible. Options: ${peopleNames.join(", ") || "loading..."}.` },
              { name: "Priority", description: `Urgency level. Options: ${priorityNames.join(", ") || "loading..."}.` },
              { name: "Status", description: `${recurringStatusNames.join(" or ") || "Active or Inactive"}. Only active tasks generate work items.` },
              { name: "Last Done", description: "Date the task was last completed. Used to calculate when it's next due." },
            ]} />
            <SubHeading>Creating a Recurring Item</SubHeading>
            <Paragraph>
              Select a Cabin and a Task template. The task name and frequency are automatically populated from the template and cannot be edited here — edit them in Data Validation under Recurring Tasks.
            </Paragraph>
            <SubHeading>Run Last Completed Check</SubHeading>
            <Paragraph>
              This button scans the Completed Maintenance archive and updates the Last Done date for each recurring item based on the most recent matching completion. Useful after bulk imports or manual corrections.
            </Paragraph>
            <SubHeading>Overdue Logic</SubHeading>
            <Paragraph>
              A recurring task is overdue when the current date exceeds (Last Done + Frequency days). Overdue items are highlighted and appear in the Dashboard's urgent items section.
            </Paragraph>
          </DocSection>

          <DocSection title="Cabin Compass" icon={<Compass className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              A 10-day occupancy forecast showing all {cabinCount} cabins across today plus the next 9 days. Each cell shows the reservation status and operational guidance for the crew.
            </Paragraph>
            <SubHeading>Columns</SubHeading>
            <FieldTable fields={[
              { name: "Date", description: "The calendar date" },
              { name: "Cabin ID", description: "Unit identifier" },
              { name: "Cabin Name", description: "Display name of the cabin" },
              { name: "Address", description: "Physical address" },
              { name: "Type", description: "City or County classification" },
              { name: "Snow Notes", description: "Special winter/snow-related instructions" },
              { name: "Reserved", description: "Whether the cabin has a reservation on this date" },
              { name: "Check-In", description: "Whether a guest is checking in on this date" },
              { name: "Check-Out", description: "Whether a guest is checking out on this date" },
              { name: "Turn", description: "True when a check-out and check-in happen on the same day (requires full clean)" },
              { name: "AM / Noon / PM", description: "Time-of-day indicators for scheduling crew work" },
              { name: "Status", description: "Computed status message with color-coded badge" },
            ]} />
            <SubHeading>Status Logic (Hierarchical)</SubHeading>
            <Paragraph>
              Status is determined by the highest-priority matching condition:
            </Paragraph>
            <BulletList items={[
              "Turn → \"Turn\" (check-out + check-in same day, full clean required)",
              "Check-In → \"Open all morning, next check-in 4pm\"",
              "Check-Out → \"Check-out 10am - Next check-in DDD mm/dd\" (shows next booking day/date)",
              "Not Reserved → \"Open all day - Next check-in DDD mm/dd\" (shows next upcoming check-in)",
              "Otherwise → \"Occupied\" (guest is staying)",
            ]} />
            <SubHeading>Hold Bookings</SubHeading>
            <Paragraph>
              Bookings without a Res ID (Reservation Number) are treated as holds — for housekeeping, maintenance, or other internal reasons. Hold days are treated as open and not reserved, so the cabin shows as available for maintenance work on those days. This applies to all Cabin Compass fields: Reserved, Check-In, Check-Out, Turn, AM/Noon/PM, and Status.
            </Paragraph>
            <SubHeading>Features</SubHeading>
            <BulletList items={[
              `Multi-select cabin filter (searchable) to focus on specific properties among the ${cabinCount} cabins`,
              "Type filter (City/County) to view cabins by classification",
              "Auto-refreshes daily as booking data changes",
              "Color-coded status badges for quick visual scanning",
            ]} />
          </DocSection>

          <DocSection title="Weekly View" icon={<CalendarDays className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Generates a 7-day task list (today + 6 days) showing which maintenance items can be worked on each day based on cabin availability. Only cabins that are not reserved appear in the list.
            </Paragraph>
            <SubHeading>How It Works</SubHeading>
            <BulletList items={[
              "Click \"Run This Week's Tasks\" to generate the task list",
              "For each day in the 7-day window, the system checks which cabins have Reserved = False (from booking data)",
              "For each available cabin, all open maintenance items for that cabin are pulled in",
              "Items can repeat across multiple days if the cabin is open on multiple days",
              "Results are grouped by day in separate tables",
            ]} />
            <SubHeading>Columns per Day</SubHeading>
            <FieldTable fields={[
              { name: "Date", description: "The date the work can be done" },
              { name: "Cabin ID", description: "Unit identifier" },
              { name: "Cabin Name", description: "Display name" },
              { name: "Task", description: "Maintenance task description" },
              { name: "Assigned", description: "Assigned person" },
              { name: "Priority", description: "Task priority level" },
              { name: "Status", description: "Current task status" },
              { name: "Type", description: "Recurring or Non-Recurring" },
              { name: "Recurring", description: "Whether this is a recurring task" },
            ]} />
            <SubHeading>Hold Bookings</SubHeading>
            <Paragraph>
              Bookings without a Res ID are treated as holds and those days count as open/available. This means maintenance tasks will appear for cabins on hold days, since the cabin is accessible for work.
            </Paragraph>
            <SubHeading>Features</SubHeading>
            <BulletList items={[
              "Multi-select filters for Cabins (searchable), People, Priorities, Statuses, and Types",
              "Export CSV downloads the full weekly task list",
              "Tasks only appear on days when the cabin is available (not reserved)",
            ]} />
          </DocSection>

          <DocSection title="Dashboard" icon={<Home className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Overview dashboard providing key metrics and highlights. Shows at-a-glance information about the current state of maintenance operations.
            </Paragraph>
            <SubHeading>Stat Cards</SubHeading>
            <Paragraph>
              Six summary cards at the top: Total Open Items, Emergency, High Priority, Escalated, Overdue Recurring, and Unassigned. Click any card to view the detailed list of items in that category.
            </Paragraph>
            <SubHeading>Dashboard Sections</SubHeading>
            <BulletList items={[
              "Urgent items: Emergency and High priority tasks requiring immediate attention",
              "Overdue recurring tasks: Recurring items past their frequency window",
              "Recent activity: Latest changes and completions",
              "Cabin filter to focus on specific properties",
            ]} />
            <SubHeading>View As (Admin Only)</SubHeading>
            <Paragraph>
              Administrators can use the "View As" dropdown to preview the dashboard as a specific team member. This filters the view to show only items assigned to that person, simulating their restricted view.
            </Paragraph>
          </DocSection>

          <DocSection title="Bookings" icon={<FileSpreadsheet className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Reservation and booking data imported from external sources. This data drives the Cabin Compass and Weekly View pages by determining cabin availability. Admin-only page.
            </Paragraph>
            <SubHeading>Features</SubHeading>
            <BulletList items={[
              "Searchable, paginated table of all reservation records",
              "Filter by cabin name and booking source",
              "Sortable columns for any field",
              "CSV/Excel import: Upload a file to replace all existing bookings. The file must match the expected column template.",
              "Clear all bookings option to reset the table",
              "Last import timestamp displayed in Eastern time",
            ]} />
            <SubHeading>Import Process</SubHeading>
            <Paragraph>
              The import process validates that the uploaded file matches the expected column template. If validation passes, all existing bookings are replaced with the new data. The import timestamp is recorded for reference. Supported file formats are CSV and Excel (.xlsx).
            </Paragraph>
          </DocSection>

          <DocSection title="Data Validation" icon={<Database className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Manage the dropdown values and reference data used throughout the application. Admin-only page. Changes here affect the options available in all forms and filters.
            </Paragraph>
            <SubHeading>Tabs</SubHeading>
            <BulletList items={[
              `Cabins — View and manage all ${cabinCount} properties. Edit cabin name, address, Type (City/County), and Snow Notes.`,
              "Recurring Tasks — Create and edit task templates with name, notes, and frequency (in days). These templates are used when creating recurring maintenance items.",
              "People — Manage the list of assignable people that appear in dropdown menus.",
              `Priorities — Manage priority levels (${priorityNames.join(", ") || "loading..."}).`,
              `Maint. Status — Manage maintenance status values (${maintStatusNames.join(", ") || "loading..."}).`,
              `Recurring Status — Manage recurring task statuses (${recurringStatusNames.join(", ") || "loading..."}).`,
            ]} />
            <SubHeading>Recurring Task Templates</SubHeading>
            <Paragraph>
              Templates define reusable tasks with a name, optional notes, and a recurrence frequency in days. When a recurring maintenance item is created, it references a template. The task name and frequency shown on the Recurring Maintenance page come from the template and are read-only there — edit them here.
            </Paragraph>
          </DocSection>

          <DocSection title="HeavenChat (AI Assistant)" icon={<Bot className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              A natural language chat interface powered by OpenAI that allows administrators to query maintenance data using plain English. Admin-only page.
            </Paragraph>
            <SubHeading>Capabilities</SubHeading>
            <BulletList items={[
              "Ask questions about maintenance data in plain English (e.g., \"Show me all open tasks for HC-001\")",
              "The AI generates and runs SQL queries against the database to retrieve answers",
              "Responses include formatted tables, lists, and highlighted data",
              "Built-in suggested prompts for common queries",
              "Chat history is maintained during the session for follow-up questions",
              "Embedded company knowledge about cabin operations and maintenance workflows",
            ]} />
            <SubHeading>Tips</SubHeading>
            <Paragraph>
              Be specific in your questions for the best results. You can ask about open items, completion rates, overdue tasks, assignment workload, and more. The AI has read-only access to the database and cannot modify any data.
            </Paragraph>
          </DocSection>

          <DocSection title="Email Notifications" icon={<Bell className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              A rule-based system for sending automated email notifications when specific maintenance events occur. Admin-only page. Emails are sent via AgentMail.
            </Paragraph>
            <SubHeading>Notification Triggers</SubHeading>
            <BulletList items={[
              "Task Escalated: When a maintenance item's status is changed to Escalated",
              "Task Assigned: When a maintenance item is assigned to a person",
              "Task Completed: When a maintenance item is marked as complete",
              "Task Created: When a new maintenance item is created",
            ]} />
            <SubHeading>Recipient Types</SubHeading>
            <BulletList items={[
              "All Administrators: Sends to all users with the Administrator role",
              "Assigned Person: Sends to the person assigned to the task (if they have a user account)",
              "Triggered By: Sends to the user who performed the action",
              "Custom: Sends to specific email addresses configured in the rule",
            ]} />
            <SubHeading>Template Placeholders</SubHeading>
            <Paragraph>
              Email subjects and bodies support placeholders that are replaced with actual values when sent. Available placeholders include: {"{{cabinId}}"}, {"{{cabinName}}"}, {"{{task}}"}, {"{{priority}}"}, {"{{status}}"}, {"{{assignedTo}}"}, {"{{type}}"}, {"{{notes}}"}, {"{{completedBy}}"}, {"{{completedDate}}"}, {"{{triggeredBy}}"}, and {"{{logDate}}"}.
            </Paragraph>
            <SubHeading>Managing Rules</SubHeading>
            <Paragraph>
              Create rules by selecting a trigger, recipient type, and composing email templates. Rules can be enabled or disabled individually using the toggle switch. Edit or delete existing rules at any time.
            </Paragraph>
          </DocSection>

        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Administration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 pt-0 p-3 md:p-6">

          <DocSection title="User Administration" icon={<Users className="w-4 h-4 text-muted-foreground" />}>
            <SubHeading>Administrator View</SubHeading>
            <Paragraph>
              Full user management: view all users, create new accounts, edit email/password/role, and delete users. Cannot delete the last Administrator account to prevent lockout.
            </Paragraph>
            <SubHeading>User View</SubHeading>
            <Paragraph>
              Users see "My Account" showing their name and role, with the ability to change their own password.
            </Paragraph>
            <SubHeading>View As (Admin Only)</SubHeading>
            <Paragraph>
              Administrators can use the "View As" dropdown on several pages (Dashboard, Weekly View) to preview the application as a specific team member. This filters the view to only show items assigned to that person, letting admins verify what each user sees.
            </Paragraph>
            <SubHeading>Roles</SubHeading>
            <FieldTable fields={[
              { name: "Administrator", description: "Full access to all pages including Bookings, Data Validation, Audit Logs, Email Notifications, HeavenChat, and user management. Can Reset Test Data and use View As." },
              { name: "User", description: "Access to maintenance operations (Maintenance Log, Completed, Recurring, Cabin Compass, Weekly View, Dashboard). Cannot see Bookings, Data Validation, Audit Logs, Email Notifications, or HeavenChat. User Administration shows only own account." },
            ]} />
          </DocSection>

          <DocSection title="Audit Logs" icon={<FileText className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Complete audit trail of all user actions in the system. Admin-only page.
            </Paragraph>
            <SubHeading>Tracked Actions</SubHeading>
            <BulletList items={[
              "User logins and logouts",
              "Create, update, and delete operations on maintenance items, recurring tasks, cabins, and other records",
              "Data exports (CSV downloads)",
              "Password changes and resets",
              "Booking imports and clears",
              "Test data resets",
            ]} />
            <SubHeading>Features</SubHeading>
            <BulletList items={[
              "Search bar to filter log entries by action text",
              "Filter by user email",
              "Filter by date",
              "Clear all button to purge the audit log (with confirmation)",
            ]} />
          </DocSection>

          <DocSection title="Reset Test Data" icon={<Shield className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Admin-only function available in the sidebar. Clears all cabins, maintenance logs, recurring maintenance, validation tables, and bookings, then reloads them from the original Excel file data. This is a destructive action that cannot be undone. A confirmation dialog is shown before proceeding.
            </Paragraph>
          </DocSection>

        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Common Features</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 pt-0 p-3 md:p-6">

          <DocSection title="Filtering & Search" icon={<Filter className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Most table pages support a combination of text search and multi-select filters. Search typically matches across multiple fields (cabin ID, name, task description, notes). Multi-select filters allow selecting multiple values — only items matching at least one selected value are shown. When no values are selected, all items are shown (no filter applied).
            </Paragraph>
            <Paragraph>
              Cabin filters include a search box within the dropdown for quickly finding specific cabins among the {cabinCount} properties.
            </Paragraph>
          </DocSection>

          <DocSection title="Sorting" icon={<ArrowUpDown className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Click any column header to sort by that field. Click again to toggle between ascending and descending order. The current sort direction is indicated by an arrow icon in the column header.
            </Paragraph>
          </DocSection>

          <DocSection title="Column Customization" icon={<Columns className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Tables on the Maintenance Log and Completed Maintenance pages support column visibility and resizing.
            </Paragraph>
            <BulletList items={[
              "Column Visibility: Click the columns dropdown to toggle individual columns on or off. Use \"Show All\" or \"Clear All\" shortcuts.",
              "Column Resizing: Drag the right edge of any column header to adjust its width. Double-click a column edge to reset it to the default width. Column widths are saved in your browser and persist across sessions.",
            ]} />
          </DocSection>

          <DocSection title="CSV Export" icon={<Download className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Available on Maintenance Log, Completed Maintenance, and Weekly View pages. Click the Export button to open the export dialog with the following options:
            </Paragraph>
            <BulletList items={[
              "Columns: Choose between \"Visible columns only\" (exports only the columns currently shown) or \"All columns\" (exports every field).",
              "Data: Choose between \"Filtered data only\" (exports only what matches your current filters) or \"All data\" (exports everything regardless of filters).",
            ]} />
            <Paragraph>
              The export action is recorded in the audit log.
            </Paragraph>
          </DocSection>

          <DocSection title="Photo Management" icon={<Camera className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              Photos can be attached to maintenance items during creation, editing, or when marking items as complete. Up to 10 photos can be uploaded at a time. Photos are displayed as a count with a camera icon in the table. Click to open a fullscreen viewer with previous/next navigation for multiple photos.
            </Paragraph>
          </DocSection>

          <DocSection title="Data Import" icon={<Upload className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              The Bookings page supports uploading CSV or Excel (.xlsx) files to replace all booking data. The uploaded file is validated against an expected column template before import. A successful import replaces all existing booking records and records the import timestamp.
            </Paragraph>
          </DocSection>

          <DocSection title="Mobile Experience" icon={<Smartphone className="w-4 h-4 text-muted-foreground" />}>
            <Paragraph>
              The application is fully optimized for mobile devices. On screens narrower than 768px, the following mobile-specific features activate automatically:
            </Paragraph>
            <SubHeading>Navigation</SubHeading>
            <BulletList items={[
              "Bottom Navigation Bar: Quick access to Maintenance Log, Weekly View, Dashboard, and Cabin Compass via a fixed bar at the bottom of the screen. Tap \"More\" to open the full sidebar.",
              "The sidebar is hidden by default on mobile and opens as an overlay when tapped.",
            ]} />
            <SubHeading>Filters</SubHeading>
            <BulletList items={[
              "On mobile, all page filters collapse into a single \"Filters\" button that shows the count of active filters.",
              "Tapping the button opens a slide-up panel with all filters stacked vertically for easy touch interaction.",
            ]} />
            <SubHeading>Tables & Forms</SubHeading>
            <BulletList items={[
              "Tables use tighter padding on mobile for better data density.",
              "Action buttons have larger touch targets (44px minimum) for reliable tapping.",
              "Forms and dialogs expand to fill the full screen on mobile for easier data entry.",
              "The Cabin Compass pins the Cabin ID and Name columns when scrolling horizontally.",
              "Floating Action Buttons (FAB) replace toolbar \"Add New\" buttons for thumb-friendly access.",
            ]} />
            <SubHeading>Gestures</SubHeading>
            <BulletList items={[
              "Pull-to-Refresh: Pull down on any main data page to refresh the data.",
            ]} />
          </DocSection>

        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Dropdown Values Reference</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-3 p-3 md:p-6">
          <p>These values are managed via the Data Validation page and appear in dropdown menus throughout the app. The values shown below reflect the current live data.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-4">
            <div>
              <h4 className="font-semibold text-foreground mb-1">People ({peopleNames.length})</h4>
              <div className="flex flex-wrap gap-1">
                {peopleNames.map((p) => (
                  <Badge key={p} variant="outline" className="text-[10px]">{p}</Badge>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-semibold text-foreground mb-1">Priorities ({priorityNames.length})</h4>
              <div className="flex flex-wrap gap-1">
                {priorityNames.map((p) => (
                  <Badge key={p} variant="outline" className="text-[10px]">{p}</Badge>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-semibold text-foreground mb-1">Maintenance Statuses ({maintStatusNames.length})</h4>
              <div className="flex flex-wrap gap-1">
                {maintStatusNames.map((s) => (
                  <Badge key={s} variant="outline" className="text-[10px]">{s}</Badge>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-semibold text-foreground mb-1">Recurring Statuses ({recurringStatusNames.length})</h4>
              <div className="flex flex-wrap gap-1">
                {recurringStatusNames.map((s) => (
                  <Badge key={s} variant="outline" className="text-[10px]">{s}</Badge>
                ))}
              </div>
            </div>
          </div>
          <p className="text-[11px] italic mt-2">These values update automatically when changes are made in Data Validation.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Default Values</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground leading-relaxed p-3 md:p-6">
          <p className="mb-2">When creating new items, the following defaults are applied:</p>
          <FieldTable fields={[
            { name: "Maintenance Log", description: "Assigned: Josh, Priority: High, Status: New, Type: Non-Recurring" },
            { name: "Recurring Maintenance", description: "Assigned: Josh, Priority: High, Status: Active" },
            { name: "Completed Date", description: "Defaults to today's date when marking an item complete" },
          ]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm md:text-base">Authentication</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground leading-relaxed space-y-2 p-3 md:p-6">
          <p>
            All pages require authentication. Users must log in with their email and password. Sessions persist until logout or session expiration.
          </p>
          <p>
            The login page accepts an email address and password. After successful login, the user is directed to the Maintenance Log page. All actions during the session are recorded in the audit log with the user's email.
          </p>
          <p>
            The Logout button is located at the bottom of the sidebar under the Administration section. Logging out clears the session and returns to the login page.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
