import { Outlet } from "react-router-dom";

import { NavBar } from "./NavBar";
import { ThemeToggleFab } from "../theme/ThemeToggleFab";

export function AppLayout() {
  return (
    <div className="min-h-screen">
      <NavBar />
      <main className="page-shell">
        <Outlet />
      </main>
      <ThemeToggleFab />
    </div>
  );
}
