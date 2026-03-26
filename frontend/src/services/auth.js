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

export async function updateMyPassword(payload) {
  try {
    const response = await apiClient.patch("/auth/me/password", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "修改密码失败"));
  }
}

export async function updateMyAvatar(payload) {
  try {
    const response = await apiClient.patch("/auth/me/avatar", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新头像失败"));
  }
}

export async function uploadMyAvatar(file) {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const response = await apiClient.post("/auth/me/avatar/upload", formData);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "上传头像失败"));
  }
}
