"use client"

import { ChartColumn, LayoutDashboard, Settings, Store } from "lucide-react"

import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, isActive: true },
  { label: "Platforms", icon: Store, isActive: false },
  { label: "Reports", icon: ChartColumn, isActive: false },
  { label: "Settings", icon: Settings, isActive: false },
] as const

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-8 items-center gap-2 px-2">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary">
            <span className="text-xs font-semibold text-primary-foreground">B</span>
          </div>
          <span className="truncate text-sm font-semibold tracking-tight">Billify</span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map(({ label, icon: Icon, isActive }) => (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton isActive={isActive} tooltip={label}>
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Akshat">
              <Avatar>
                <AvatarFallback>A</AvatarFallback>
              </Avatar>
              <div className={cn("flex flex-col gap-0.5 overflow-hidden")}>
                <span className="text-sm font-medium">Akshat</span>
                <span className="truncate text-xs text-muted-foreground">
                  akshathg7@gmail.com
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
