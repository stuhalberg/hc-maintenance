import { useState } from "react";
import { useLocation, Link } from "wouter";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Compass,
  Wrench,
  CheckCircle2,
  RefreshCw,
  CalendarDays,
  CalendarRange,
  Home,
  Database,
  FileSpreadsheet,
  FileText,
  LogOut,
  Users,
  RotateCcw,
  Loader2,
  BookOpen,
  Bot,
  Mail,
  Building2,
  ClipboardList,
  Droplets,
  Phone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import logoImg from "@assets/heavens-cabins-logo.png";

const allNavItems = [
  { title: "Maintenance Log", url: "/maintenance", icon: Wrench, adminOnly: false },
  { title: "Completed Maintenance", url: "/completed", icon: CheckCircle2, adminOnly: false },
  { title: "Recurring Maintenance", url: "/recurring", icon: RefreshCw, adminOnly: false },
  { title: "Cabin Compass", url: "/compass", icon: Compass, adminOnly: false },
  { title: "Weekly View", url: "/weekly", icon: CalendarDays, adminOnly: false },
  { title: "Dashboard", url: "/dashboard", icon: Home, adminOnly: false },
  { title: "Bookings", url: "/bookings", icon: FileSpreadsheet, adminOnly: true },
  { title: "Reservation Grid", url: "/reservation-grid", icon: CalendarRange, adminOnly: true },
  { title: "Cabin Info", url: "/cabin-info", icon: Building2, adminOnly: false },
  { title: "Deep Cleans", url: "/deep-cleaning", icon: Droplets, adminOnly: true },
  { title: "HeavenChat", url: "/ai-assistant", icon: Bot, adminOnly: true },
];

const adminItems = [
  { title: "User Administration", url: "/user-admin", icon: Users },
  { title: "Data Validation", url: "/validation", icon: Database },
  { title: "Email Notifications", url: "/email-notifications", icon: Mail },
  { title: "Policies & Procedures", url: "/policies", icon: ClipboardList },
  { title: "Comm Templates", url: "/comm-templates", icon: Phone },
  { title: "Audit Logs", url: "/audit-logs", icon: FileText },
  { title: "App Documentation", url: "/app-docs", icon: BookOpen },
];

interface AppSidebarProps {
  onLogout: () => void;
  userRole?: string;
}

export function AppSidebar({ onLogout, userRole }: AppSidebarProps) {
  const [location] = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const queryClient = useQueryClient();
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetResult, setResetResult] = useState<Record<string, number> | null>(null);

  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    onLogout();
  };

  const handleResetClick = () => {
    setShowResetConfirm(true);
  };

  const handleResetConfirm = async () => {
    setShowResetConfirm(false);
    setResetLoading(true);
    try {
      const resp = await fetch("/api/reset-test-data", {
        method: "POST",
        credentials: "include",
      });
      if (!resp.ok) {
        const err = await resp.json();
        throw new Error(err.message || "Reset failed");
      }
      const data = await resp.json();
      setResetResult(data.counts);
      queryClient.invalidateQueries();
    } catch (err: any) {
      alert(err.message || "Reset failed");
    } finally {
      setResetLoading(false);
    }
  };

  const isAdmin = userRole === "Administrator";
  const isSuperUser = userRole === "Super User";
  const isUser = userRole === "User";
  const navItems = isUser
    ? allNavItems.filter((item) => item.url === "/weekly" || item.url === "/cabin-info")
    : isAdmin
      ? allNavItems
      : isSuperUser
        ? allNavItems.filter((item) => !item.adminOnly || item.url === "/bookings" || item.url === "/reservation-grid" || item.url === "/cabin-info" || item.url === "/deep-cleaning" || item.url === "/ai-assistant")
        : allNavItems.filter((item) => !item.adminOnly);

  return (
    <Sidebar>
      <SidebarHeader className="p-0 pb-2">
        <div className="flex flex-col items-center">
          <img
            src={logoImg}
            alt="Heaven's Cabins"
            className="w-full h-auto"
            data-testid="img-brand-logo"
          />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="py-0">
          <SidebarGroupLabel className="text-[10px] tracking-widest uppercase text-sidebar-foreground/40 h-6 mb-0">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0">
              {navItems.map((item) => {
                const isActive =
                  item.url === "/maintenance"
                    ? location === "/" || location === "/maintenance"
                    : location.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      data-active={isActive}
                      className={`h-8 text-[13px] ${isActive ? "bg-sidebar-accent text-[#9a7352] font-medium" : ""}`}
                    >
                      <Link href={item.url} onClick={handleNavClick} data-testid={`link-nav-${item.title.toLowerCase().replace(/\s/g, "-")}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="py-0">
          <SidebarGroupLabel className="text-[10px] tracking-widest uppercase text-sidebar-foreground/40 h-6 mb-0">
            Administration
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0">
              {(isAdmin ? adminItems : [{ title: "User Administration", url: "/user-admin", icon: Users }, { title: "Policies & Procedures", url: "/policies", icon: ClipboardList }, { title: "Comm Templates", url: "/comm-templates", icon: Phone }, { title: "App Documentation", url: "/app-docs", icon: BookOpen }]).map((item) => {
                const isActive = location.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      data-active={isActive}
                      className={`h-8 text-[13px] ${isActive ? "bg-sidebar-accent text-[#9a7352] font-medium" : ""}`}
                    >
                      <Link href={item.url} onClick={handleNavClick} data-testid={`link-nav-${item.title.toLowerCase().replace(/\s/g, "-")}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
              
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={handleLogout}
                  className="h-8 text-[13px]"
                  data-testid="button-logout"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      

      
    </Sidebar>
  );
}
