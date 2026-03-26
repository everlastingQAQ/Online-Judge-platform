import { Navigate, createBrowserRouter } from "react-router-dom";

import { RequireAdmin } from "../components/auth/RequireAdmin";
import { RequireAuth } from "../components/auth/RequireAuth";
import { AdminContestEditorPage } from "../pages/AdminContestEditorPage";
import { AdminContestBatchPage } from "../pages/AdminContestBatchPage";
import { AdminContestProblemsPage } from "../pages/AdminContestProblemsPage";
import { AdminContestSnapshotPage } from "../pages/AdminContestSnapshotPage";
import { AdminContestsPage } from "../pages/AdminContestsPage";
import { AdminJudgePage } from "../pages/AdminJudgePage";
import { AppLayout } from "../components/layout/AppLayout";
import { AdminProblemEditorPage } from "../pages/AdminProblemEditorPage";
import { AdminProblemBatchPage } from "../pages/AdminProblemBatchPage";
import { AdminProblemsPage } from "../pages/AdminProblemsPage";
import { AdminUserGeneratePage } from "../pages/AdminUserGeneratePage";
import { AdminUserImportPage } from "../pages/AdminUserImportPage";
import { AdminUserBatchPage } from "../pages/AdminUserBatchPage";
import { AdminUsersPage } from "../pages/AdminUsersPage";
import { BlogDetailPage } from "../pages/BlogDetailPage";
import { BlogEditorPage } from "../pages/BlogEditorPage";
import { BlogsPage } from "../pages/BlogsPage";
import { ContestDetailPage } from "../pages/ContestDetailPage";
import { ContestLeaderboardPage } from "../pages/ContestLeaderboardPage";
import { ContestParticipantsPage } from "../pages/ContestParticipantsPage";
import { ContestSubmissionsPage } from "../pages/ContestSubmissionsPage";
import { ContestsPage } from "../pages/ContestsPage";
import { HomePage } from "../pages/HomePage";
import { LeaderboardPage } from "../pages/LeaderboardPage";
import { LoginPage } from "../pages/LoginPage";
import { ProblemDetailPage } from "../pages/ProblemDetailPage";
import { ProblemDiscussionIndexPage } from "../pages/ProblemDiscussionIndexPage";
import { ProblemDiscussionPage } from "../pages/ProblemDiscussionPage";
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
      { path: "blogs", element: <BlogsPage /> },
      { path: "blogs/:id", element: <BlogDetailPage /> },
      { path: "problems", element: <ProblemsPage /> },
      { path: "problem-discussions", element: <ProblemDiscussionIndexPage /> },
      { path: "contest/:contestId/problem/:problemLabel", element: <ProblemDetailPage /> },
      { path: "problem/:problemKey/discussion", element: <ProblemDiscussionPage /> },
      { path: "problem/:problemKey", element: <ProblemDetailPage /> },
      { path: "problems/:problemKey/discussion", element: <ProblemDiscussionPage /> },
      { path: "problems/:problemKey", element: <ProblemDetailPage /> },
      { path: "contests", element: <ContestsPage /> },
      { path: "contests/:id", element: <ContestDetailPage /> },
      { path: "contests/:id/participants", element: <ContestParticipantsPage /> },
      { path: "contests/:id/submissions", element: <ContestSubmissionsPage /> },
      { path: "contests/:id/leaderboard", element: <ContestLeaderboardPage /> },
      { path: "leaderboard", element: <LeaderboardPage /> },
      { path: "judge", element: <AdminJudgePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: "profile", element: <ProfilePage /> },
          { path: "users/:username", element: <ProfilePage /> },
          { path: "blogs/new", element: <BlogEditorPage /> },
          { path: "blogs/:id/edit", element: <BlogEditorPage /> },
          { path: "settings", element: <SettingsPage /> },
          { path: "submissions", element: <SubmissionsPage /> },
          { path: "submissions/:id", element: <SubmissionDetailPage /> },
        ],
      },
      {
        element: <RequireAdmin />,
        children: [
          { path: "admin/problems", element: <AdminProblemsPage /> },
          { path: "admin/problems/batch", element: <AdminProblemBatchPage /> },
          { path: "admin/problems/new", element: <AdminProblemEditorPage /> },
          { path: "admin/problems/:id", element: <AdminProblemEditorPage /> },
          { path: "admin/contests", element: <AdminContestsPage /> },
          { path: "admin/users", element: <AdminUsersPage /> },
          { path: "admin/users/batch", element: <AdminUserBatchPage /> },
          { path: "admin/users/import", element: <AdminUserImportPage /> },
          { path: "admin/users/generate", element: <AdminUserGeneratePage /> },
          { path: "admin/contests/batch", element: <AdminContestBatchPage /> },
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
