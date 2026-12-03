import React from "react";
import AppShell from "./AppShell";

/** Layout for /admin routes. AppShell shows the admin navigation for admin users. */
const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppShell>{children}</AppShell>
);

export default AdminLayout;
