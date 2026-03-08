import { useState, useEffect, useRef, useCallback } from "react";
import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ArrowUp } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import CabinCompassPage from "@/pages/cabin-compass";
import MaintenanceLogPage from "@/pages/maintenance-log";
import CompletedPage from "@/pages/completed";
import RecurringPage from "@/pages/recurring";
import WeeklyViewPage from "@/pages/weekly-view";
import DataValidationPage from "@/pages/data-validation";
import BookingsPage from "@/pages/bookings";
import UserAdminPage from "@/pages/user-admin";
import AuditLogsPage from "@/pages/audit-logs";
import AppDocumentationPage from "@/pages/app-documentation";
import AIAssistantPage from "@/pages/ai-assistant";
import EmailNotificationsPage from "@/pages/email-notifications";
import BookingCalendarPage from "@/pages/booking-calendar";
import CabinInfoPage from "@/pages/cabin-info";
import LoginPage from "@/pages/login";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import GuestFeedbackPage from "@/pages/guest-feedback";
import PoliciesPage from "@/pages/policies";
import CommTemplatesPage from "@/pages/comm-templates";
import DeepCleaningPage from "@/pages/deep-cleaning";

const pageTitles: Record<string, string> = {
  "/": "Maintenance Log",
  "/dashboard": "Dashboard",
  "/compass": "Cabin Compass",
  "/maintenance": "Maintenance Log",
  "/completed": "Completed Maintenance",
  "/recurring": "Recurring Maintenance",
  "/weekly": "Weekly View",
  "/bookings": "Bookings",
  "/reservation-grid": "Reservation Grid",
  "/validation": "Data Validation",
  "/user-admin": "User Administration",
  "/email-notifications": "Email Notifications",
  "/audit-logs": "Audit Logs",
  "/app-docs": "App Documentation",
  "/ai-assistant": "HeavenChat",
  "/cabin-info": "Cabin Info",
  "/deep-cleaning": "Deep Cleans",
  "/policies": "Policies & Procedures",
  "/comm-templates": "Communication Templates",
};

function UserRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => { setLocation("/weekly"); }, [setLocation]);
  return null;
}

function Router({ userRole }: { userRole: string }) {
  const isAdmin = userRole === "Administrator";
  const isSuperUser = userRole === "Super User";
  const isUser = userRole === "User";

  if (isUser) {
    return (
      <Switch>
        <Route path="/weekly" component={WeeklyViewPage} />
        <Route path="/user-admin" component={UserAdminPage} />
        <Route path="/app-docs" component={AppDocumentationPage} />
        <Route path="/cabin-info" component={CabinInfoPage} />
        <Route path="/policies" component={PoliciesPage} />
        <Route path="/comm-templates" component={CommTemplatesPage} />
        <Route component={UserRedirect} />
      </Switch>
    );
  }

  return (
    <Switch>
      <Route path="/" component={MaintenanceLogPage} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/compass" component={CabinCompassPage} />
      <Route path="/maintenance" component={MaintenanceLogPage} />
      <Route path="/completed" component={CompletedPage} />
      <Route path="/recurring" component={RecurringPage} />
      <Route path="/weekly" component={WeeklyViewPage} />
      {isAdmin && <Route path="/validation" component={DataValidationPage} />}
      <Route path="/cabin-info" component={CabinInfoPage} />
      {(isAdmin || isSuperUser) && <Route path="/deep-cleaning" component={DeepCleaningPage} />}
      {(isAdmin || isSuperUser) && <Route path="/bookings" component={BookingsPage} />}
      {(isAdmin || isSuperUser) && <Route path="/reservation-grid" component={BookingCalendarPage} />}
      {isAdmin && <Route path="/email-notifications" component={EmailNotificationsPage} />}
      {isAdmin && <Route path="/audit-logs" component={AuditLogsPage} />}
      <Route path="/user-admin" component={UserAdminPage} />
      <Route path="/app-docs" component={AppDocumentationPage} />
      <Route path="/policies" component={PoliciesPage} />
      <Route path="/comm-templates" component={CommTemplatesPage} />
      {(isAdmin || isSuperUser) && <Route path="/ai-assistant" component={AIAssistantPage} />}
      <Route component={NotFound} />
    </Switch>
  );
}

function MainContent({ userRole }: { userRole: string }) {
  const [location] = useLocation();
  const pageTitle = pageTitles[location] || "Heaven's Cabins";
  const mainRef = useRef<HTMLElement>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [location]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const handleScroll = () => setShowScrollTop(el.scrollTop > 300);
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = useCallback(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <header className="hidden md:flex items-center gap-3 px-4 py-2 border-b bg-background sticky top-0 z-[9999]">
        <SidebarTrigger data-testid="button-sidebar-toggle" />
        <span className="text-sm font-medium text-muted-foreground md:hidden" data-testid="text-page-title">
          {pageTitle}
        </span>
      </header>
      <main ref={mainRef} className="flex-1 overflow-auto pb-16 md:pb-0">
        <Router userRole={userRole} />
      </main>
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-20 right-4 z-40 md:hidden w-10 h-10 rounded-full bg-[#1e3a5f] text-white shadow-lg flex items-center justify-center active:bg-[#1e3a5f]/80 transition-opacity"
          data-testid="button-scroll-to-top"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

function App() {
  const [location] = useLocation();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [userRole, setUserRole] = useState<string>("");

  const isFeedbackPage = location.startsWith("/feedback/");

  useEffect(() => {
    if (isFeedbackPage) return;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setAuthenticated(true);
          setUserRole(data.role || "");
        } else {
          setAuthenticated(false);
        }
      })
      .catch(() => setAuthenticated(false));
  }, [isFeedbackPage]);

  const handleLogin = async () => {
    const res = await fetch("/api/auth/me", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setUserRole(data.role || "");
    }
    setAuthenticated(true);
  };

  if (isFeedbackPage) {
    return (
      <QueryClientProvider client={queryClient}>
        <Switch>
          <Route path="/feedback/:slug" component={GuestFeedbackPage} />
        </Switch>
      </QueryClientProvider>
    );
  }

  if (authenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <LoginPage onLogin={handleLogin} />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SidebarProvider style={style as React.CSSProperties}>
          <div className="flex h-screen w-full">
            <AppSidebar onLogout={() => { queryClient.clear(); setAuthenticated(false); setUserRole(""); }} userRole={userRole} />
            <MainContent userRole={userRole} />
            <MobileBottomNav userRole={userRole} />
          </div>
        </SidebarProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
