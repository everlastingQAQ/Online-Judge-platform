import { apiClient, extractApiError } from "./api";

export async function fetchMyProfile() {
  try {
    const response = await apiClient.get("/profile/me");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取个人主页信息失败"));
  }
}

export async function fetchProfileByUsername(username) {
  try {
    const response = await apiClient.get(`/profile/${encodeURIComponent(username)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取用户主页失败"));
  }
}
