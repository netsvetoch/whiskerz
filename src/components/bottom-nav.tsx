import { NavLink } from "react-router"
import { ClockIcon, SettingsIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const navItems = [
  { to: "/", label: "History", icon: ClockIcon },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const

export function BottomNav() {
  return (
    <nav className="sticky bottom-0 border-t bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="flex">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition-colors",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )
            }
          >
            <Icon className="size-5" />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
