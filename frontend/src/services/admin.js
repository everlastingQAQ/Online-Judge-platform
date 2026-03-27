import { apiClient, extractApiError } from "./api";

function extractDownloadFilename(headers, fallback) {
  const header = headers?.["content-disposition"] ?? headers?.["Content-Disposition"];
  const match = /filename="?([^"]+)"?/i.exec(header ?? "");
  return match?.[1] ?? fallback;
}

export async function fetchAdminProblems() {
  try {
    const response = await apiClient.get("/admin/problems");
    const payload = response.data;
    if (Array.isArray(payload)) {
      return payload;
    }
    if (Array.isArray(payload?.items)) {
      return payload.items;
    }
    return [];
  } catch (error) {
    throw new Error(extractApiError(error, "获取管理员题目列表失败"));
  }
}

export async function exportAdminProblems() {
  try {
    const response = await apiClient.get("/admin/problems/export");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "导出题目失败"));
  }
}

export async function downloadAdminProblemsPackage() {
  try {
    const response = await apiClient.get("/admin/problems/export.zip", {
      responseType: "blob",
      timeout: 0,
    });
    return {
      blob: response.data,
      filename: extractDownloadFilename(response.headers, "oj-problem-packages.zip"),
    };
  } catch (error) {
    throw new Error(extractApiError(error, "导出题目失败"));
  }
}

export async function fetchAdminProblemImportTemplate() {
  try {
    const response = await apiClient.get("/admin/problems/import/template");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取导入模板失败"));
  }
}

export async function downloadAdminProblemImportTemplatePackage() {
  try {
    const response = await apiClient.get("/admin/problems/import/template.zip", {
      responseType: "blob",
      timeout: 0,
    });
    return {
      blob: response.data,
      filename: extractDownloadFilename(response.headers, "oj-problem-package-template.zip"),
    };
  } catch (error) {
    throw new Error(extractApiError(error, "下载导入模板失败"));
  }
}

export async function exportAdminProblem(problemId) {
  try {
    const response = await apiClient.get(`/admin/problems/${problemId}/export`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "导出题目失败"));
  }
}

export async function downloadAdminProblemPackage(problemId) {
  try {
    const response = await apiClient.get(`/admin/problems/${problemId}/export.zip`, {
      responseType: "blob",
      timeout: 0,
    });
    return {
      blob: response.data,
      filename: extractDownloadFilename(response.headers, `problem-${problemId}.zip`),
    };
  } catch (error) {
    throw new Error(extractApiError(error, "导出题目失败"));
  }
}

export async function importAdminProblems(payload) {
  try {
    const response = await apiClient.post("/admin/problems/import", payload);
    return response.data;
  } catch (error) {
    const wrapped = new Error(extractApiError(error, "导入题目失败"));
    const detail = error?.response?.data?.detail;
    wrapped.details = detail?.errors ?? (Array.isArray(detail) ? detail : []);
    throw wrapped;
  }
}

export async function fetchAdminProblemDetail(problemId) {
  try {
    const response = await apiClient.get(`/admin/problems/${problemId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取题目管理详情失败"));
  }
}

export async function createAdminProblem(payload) {
  try {
    const response = await apiClient.post("/admin/problems", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "创建题目失败"));
  }
}

export async function updateAdminProblem(problemId, payload) {
  try {
    const response = await apiClient.put(`/admin/problems/${problemId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新题目失败"));
  }
}

export async function createAdminTestCase(problemId, payload) {
  try {
    const response = await apiClient.post(`/admin/problems/${problemId}/test-cases`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "创建测试点失败"));
  }
}

export async function deleteAdminProblem(problemId) {
  try {
    await apiClient.delete(`/admin/problems/${problemId}`);
  } catch (error) {
    throw new Error(extractApiError(error, "删除题目失败"));
  }
}

export async function bulkDeleteAdminProblems(problemIds) {
  try {
    const response = await apiClient.post("/admin/problems/bulk-delete", { ids: problemIds });
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "批量删除题目失败"));
  }
}

export async function updateAdminTestCase(testCaseId, payload) {
  try {
    const response = await apiClient.put(`/admin/test-cases/${testCaseId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新测试点失败"));
  }
}

export async function deleteAdminTestCase(testCaseId) {
  try {
    await apiClient.delete(`/admin/test-cases/${testCaseId}`);
  } catch (error) {
    throw new Error(extractApiError(error, "删除测试点失败"));
  }
}

export async function replaceAdminTestCases(problemId, payload) {
  try {
    const response = await apiClient.put(`/admin/problems/${problemId}/test-cases/bulk`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "批量替换测试点失败"));
  }
}

export async function fetchAdminUsers(keyword = "") {
  try {
    const response = await apiClient.get("/admin/users", {
      params: keyword.trim() ? { q: keyword.trim() } : undefined,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    throw new Error(extractApiError(error, "获取用户列表失败"));
  }
}

export async function createAdminUser(payload) {
  try {
    const response = await apiClient.post("/admin/users", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "创建用户失败"));
  }
}

export async function importAdminUsers(payload) {
  try {
    const response = await apiClient.post("/admin/users/import", payload);
    return response.data;
  } catch (error) {
    const wrapped = new Error(extractApiError(error, "导入用户失败"));
    const detail = error?.response?.data?.detail;
    wrapped.details = detail?.errors ?? [];
    throw wrapped;
  }
}

export async function generateAdminUsers(payload) {
  try {
    const response = await apiClient.post("/admin/users/generate", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "生成用户失败"));
  }
}

export async function updateAdminUser(userId, payload) {
  try {
    const normalizedPayload = {
      ...payload,
      new_password: payload.new_password?.trim() ? payload.new_password : undefined,
    };
    const response = await apiClient.patch(`/admin/users/${userId}`, normalizedPayload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新用户失败"));
  }
}

export async function deleteAdminUser(userId) {
  try {
    const response = await apiClient.delete(`/admin/users/${userId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "删除用户失败"));
  }
}

export async function bulkSetAdminUsersActive(userIds, isActive) {
  try {
    const response = await apiClient.post("/admin/users/bulk-active", {
      ids: userIds,
      is_active: isActive,
    });
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, isActive ? "批量启用用户失败" : "批量停用用户失败"));
  }
}
