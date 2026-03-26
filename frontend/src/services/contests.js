import { apiClient, extractApiError } from "./api";

export async function fetchContests() {
  try {
    const response = await apiClient.get("/contests");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛列表失败"));
  }
}

export async function fetchContestDetail(contestId) {
  try {
    const response = await apiClient.get(`/contests/${contestId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛详情失败"));
  }
}

export async function fetchContestLeaderboard(contestId) {
  try {
    const response = await apiClient.get(`/contests/${contestId}/leaderboard`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛排行榜失败"));
  }
}

export async function registerContest(contestId) {
  try {
    const response = await apiClient.post(`/contests/${contestId}/register`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "比赛报名失败"));
  }
}

export async function unregisterContest(contestId) {
  try {
    await apiClient.delete(`/contests/${contestId}/register`);
  } catch (error) {
    throw new Error(extractApiError(error, "取消报名失败"));
  }
}

export async function fetchMyContestSubmissions(contestId) {
  try {
    const response = await apiClient.get(`/contests/${contestId}/my-submissions`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛内我的提交失败"));
  }
}

export async function fetchAdminContests() {
  try {
    const response = await apiClient.get("/admin/contests");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛管理列表失败"));
  }
}

export async function fetchAdminContestDetail(contestId) {
  try {
    const response = await apiClient.get(`/admin/contests/${contestId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛管理详情失败"));
  }
}

export async function fetchAdminContestLeaderboard(contestId) {
  try {
    const response = await apiClient.get(`/admin/contests/${contestId}/leaderboard`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取比赛管理排行榜失败"));
  }
}

export async function createAdminContestAnnouncement(contestId, payload) {
  try {
    const response = await apiClient.post(`/admin/contests/${contestId}/announcements`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "创建比赛公告失败"));
  }
}

export async function updateAdminContestAnnouncement(contestId, announcementId, payload) {
  try {
    const response = await apiClient.put(`/admin/contests/${contestId}/announcements/${announcementId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新比赛公告失败"));
  }
}

export async function deleteAdminContestAnnouncement(contestId, announcementId) {
  try {
    await apiClient.delete(`/admin/contests/${contestId}/announcements/${announcementId}`);
  } catch (error) {
    throw new Error(extractApiError(error, "删除比赛公告失败"));
  }
}

export async function createAdminContest(payload) {
  try {
    const response = await apiClient.post("/admin/contests", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "创建比赛失败"));
  }
}

export async function updateAdminContest(contestId, payload) {
  try {
    const response = await apiClient.put(`/admin/contests/${contestId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新比赛失败"));
  }
}

export async function releaseAdminContestScoreboard(contestId) {
  try {
    const response = await apiClient.post(`/admin/contests/${contestId}/release-scoreboard`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "揭榜失败"));
  }
}

export async function relockAdminContestScoreboard(contestId) {
  try {
    const response = await apiClient.post(`/admin/contests/${contestId}/relock-scoreboard`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "重新封榜失败"));
  }
}

export async function exportAdminContestParticipants(contestId) {
  try {
    const response = await apiClient.get(`/admin/contests/${contestId}/participants/export`, {
      responseType: "blob",
    });
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "导出报名名单失败"));
  }
}

export async function exportAdminContestScoreboardSnapshot(contestId, snapshotId) {
  try {
    const response = await apiClient.get(
      `/admin/contests/${contestId}/scoreboard-snapshots/${snapshotId}/export`,
      { responseType: "blob" },
    );
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "导出榜单快照失败"));
  }
}

export async function fetchAdminContestScoreboardSnapshot(contestId, snapshotId) {
  try {
    const response = await apiClient.get(`/admin/contests/${contestId}/scoreboard-snapshots/${snapshotId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取榜单快照失败"));
  }
}

export async function deleteAdminContest(contestId) {
  try {
    await apiClient.delete(`/admin/contests/${contestId}`);
  } catch (error) {
    throw new Error(extractApiError(error, "删除比赛失败"));
  }
}

export async function bulkDeleteAdminContests(contestIds) {
  try {
    const response = await apiClient.post("/admin/contests/bulk-delete", { ids: contestIds });
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "批量删除比赛失败"));
  }
}
