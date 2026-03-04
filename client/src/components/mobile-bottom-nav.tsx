import { useLocation, Link } from "wouter";
import { Wrench, CalendarDays, BarChart3, Compass, Menu, Users } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";

const adminNavItems = [
  { label: "Maintenance", href: "/maintenance", icon: Wrench, matchPaths: ["/", "/maintenance"] },
  { label: "Weekly", href: "/weekly", icon: CalendarDays, matchPaths: ["/weekly"] },
  { label: "Dashboard", href: "/dashboard", icon: BarChart3, matchPaths: ["/dashboard"] },
  { label: "Compass", href: "/compass", icon: Compass, matchPaths: ["/compass"] },
];

const userNavItems = [
  { label: "Weekly Tasks", href: "/weekly", icon: CalendarDays, matchPaths: ["/", "/weekly"] },
  { label: "Administration", href: "/user-admin", icon: Users, matchPaths: ["/user-admin"] },
];

export function MobileBottomNav({ userRole }: { userRole?: string }) {
  const [location] = useLocation();
  const { setOpenMobile } = useSidebar();
  const isUser = userRole === "User";
  const navItems = isUser ? userNavItems : adminNavItems;

  const isActive = (matchPaths: string[]) =>
    matchPaths.some((p) => (p === "/" ? location === "/" : location.startsWith(p)));

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t bg-[#1e3a5f]"
      data-testid="nav-mobile-bottom"
    >
      <div className="flex items-center justify-around h-14">
        {navItems.map((item) => {
          const active = isActive(item.matchPaths);
          return (
            <Link
              key={item.href}
              href={item.href}
              data-testid={`link-bottom-nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[10px] ${
                active
                  ? "text-[#9a7352] font-medium"
                  : "text-white/80"
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        {!isUser && (
          <button
            type="button"
            onClick={() => setOpenMobile(true)}
            data-testid="button-bottom-nav-more"
            className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[10px] text-white/80"
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        )}
      </div>
    </nav>
  );
}
