import { apiClient, extractApiError } from "./api";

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

export async function fetchAdminProblemImportTemplate() {
  try {
    const response = await apiClient.get("/admin/problems/import/template");
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取导入模板失败"));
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
