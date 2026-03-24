import { apiClient, extractApiError } from "./api";

export async function fetchMyProfile() {
  try {
    const response = await apiClient.get("/profile/me");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取个人主页信息失败"));
  }
}
