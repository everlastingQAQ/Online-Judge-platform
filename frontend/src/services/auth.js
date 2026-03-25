import { apiClient, extractApiError } from "./api";

export async function registerUser(payload) {
  try {
    const response = await apiClient.post("/auth/register", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "注册失败"));
  }
}

export async function loginUser(payload) {
  try {
    const response = await apiClient.post("/auth/login", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "登录失败"));
  }
}

export async function fetchCurrentUser() {
  try {
    const response = await apiClient.get("/auth/me");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取用户信息失败"));
  }
}

export async function updateMyEmail(payload) {
  try {
    const response = await apiClient.patch("/auth/me/email", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新邮箱失败"));
  }
}

export async function updateMyUsername(payload) {
  try {
    const response = await apiClient.patch("/auth/me/username", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "修改用户名失败"));
  }
}

export async function updateMyPassword(payload) {
  try {
    const response = await apiClient.patch("/auth/me/password", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "修改密码失败"));
  }
}
