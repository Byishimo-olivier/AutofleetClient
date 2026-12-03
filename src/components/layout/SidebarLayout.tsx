import React from "react";
import AppShell from "./AppShell";

/**
 * Layout for owner (and shared) dashboard routes. Navigation items are chosen
 * by the signed-in user's role inside AppShell.
 */
const SidebarLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppShell>{children}</AppShell>
);

export default SidebarLayout;
