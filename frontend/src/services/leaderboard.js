import { apiClient, extractApiError } from "./api";

export async function fetchLeaderboard() {
  try {
    const response = await apiClient.get("/leaderboard");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取排行榜失败"));
  }
}
