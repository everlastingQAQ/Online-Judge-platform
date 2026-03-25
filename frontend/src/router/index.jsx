import { Navigate, createBrowserRouter } from "react-router-dom";

import { RequireAdmin } from "../components/auth/RequireAdmin";
import { RequireAuth } from "../components/auth/RequireAuth";
import { AdminContestEditorPage } from "../pages/AdminContestEditorPage";
import { AdminContestProblemsPage } from "../pages/AdminContestProblemsPage";
import { AdminContestSnapshotPage } from "../pages/AdminContestSnapshotPage";
import { AdminContestsPage } from "../pages/AdminContestsPage";
import { AdminJudgePage } from "../pages/AdminJudgePage";
import { AppLayout } from "../components/layout/AppLayout";
import { AdminProblemEditorPage } from "../pages/AdminProblemEditorPage";
import { AdminProblemsPage } from "../pages/AdminProblemsPage";
import { ContestDetailPage } from "../pages/ContestDetailPage";
import { ContestLeaderboardPage } from "../pages/ContestLeaderboardPage";
import { ContestsPage } from "../pages/ContestsPage";
import { HomePage } from "../pages/HomePage";
import { LeaderboardPage } from "../pages/LeaderboardPage";
import { LoginPage } from "../pages/LoginPage";
import { ProblemDetailPage } from "../pages/ProblemDetailPage";
import { ProblemsPage } from "../pages/ProblemsPage";
import { ProfilePage } from "../pages/ProfilePage";
import { RegisterPage } from "../pages/RegisterPage";
import { SettingsPage } from "../pages/SettingsPage";
import { SubmissionDetailPage } from "../pages/SubmissionDetailPage";
import { SubmissionsPage } from "../pages/SubmissionsPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "problems", element: <ProblemsPage /> },
      { path: "contest/:contestId/problem/:problemLabel", element: <ProblemDetailPage /> },
      { path: "problem/:problemKey", element: <ProblemDetailPage /> },
      { path: "problems/:problemKey", element: <ProblemDetailPage /> },
      { path: "contests", element: <ContestsPage /> },
      { path: "contests/:id", element: <ContestDetailPage /> },
      { path: "contests/:id/leaderboard", element: <ContestLeaderboardPage /> },
      { path: "leaderboard", element: <LeaderboardPage /> },
      { path: "judge", element: <AdminJudgePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: "profile", element: <ProfilePage /> },
          { path: "settings", element: <SettingsPage /> },
          { path: "submissions", element: <SubmissionsPage /> },
          { path: "submissions/:id", element: <SubmissionDetailPage /> },
        ],
      },
      {
        element: <RequireAdmin />,
        children: [
          { path: "admin/problems", element: <AdminProblemsPage /> },
          { path: "admin/problems/new", element: <AdminProblemEditorPage /> },
          { path: "admin/problems/:id", element: <AdminProblemEditorPage /> },
          { path: "admin/contests", element: <AdminContestsPage /> },
          { path: "admin/contests/new", element: <AdminContestEditorPage /> },
          { path: "admin/contests/:id", element: <AdminContestEditorPage /> },
          { path: "admin/contests/:id/problems", element: <AdminContestProblemsPage /> },
          { path: "admin/contests/:id/snapshots/:snapshotId", element: <AdminContestSnapshotPage /> },
          { path: "admin/judge", element: <Navigate to="/judge" replace /> },
        ],
      },
    ],
  },
]);
