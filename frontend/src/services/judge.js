import { apiClient, extractApiError } from "./api";

function buildJudgeQuery(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchJudgeOverview(filters = {}) {
  try {
    const response = await apiClient.get(`/judge/overview${buildJudgeQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取判题监控失败"));
  }
}

export async function retrySubmissionByAdmin(submissionId) {
  try {
    const response = await apiClient.post(`/submissions/${submissionId}/retry`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "重试提交失败"));
  }
}

export async function retryFailedSubmissionsBatch(payload) {
  try {
    const response = await apiClient.post("/admin/judge/retry-batch", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "批量重试失败"));
  }
}

export async function rejudgeProblemSubmissions(problemId, payload = {}) {
  try {
    const response = await apiClient.post(`/admin/judge/rejudge/problems/${problemId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "按题目批量重判失败"));
  }
}

export async function rejudgeContestSubmissions(contestId, payload = {}) {
  try {
    const response = await apiClient.post(`/admin/judge/rejudge/contests/${contestId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "按比赛批量重判失败"));
  }
}
