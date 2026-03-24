import { apiClient, extractApiError } from "./api";

function buildSubmissionQuery(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function createSubmission(payload) {
  try {
    const response = await apiClient.post("/submissions", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "提交代码失败"));
  }
}

export async function fetchSubmissionDetail(submissionId) {
  try {
    const response = await apiClient.get(`/submissions/${submissionId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取提交详情失败"));
  }
}

export async function fetchMySubmissions(filters = {}) {
  try {
    const response = await apiClient.get(`/submissions/my${buildSubmissionQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取提交记录失败"));
  }
}

export async function fetchSubmissions(filters = {}) {
  try {
    const response = await apiClient.get(`/submissions${buildSubmissionQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取全部提交记录失败"));
  }
}

export async function retrySubmissionsByAdmin(submissionIds) {
  try {
    const response = await apiClient.post("/submissions/retry-batch", submissionIds);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "批量重试提交失败"));
  }
}
