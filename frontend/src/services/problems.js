import { apiClient, extractApiError } from "./api";

function buildProblemQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.q?.trim()) {
    params.set("q", filters.q.trim());
  }
  if (filters.difficulty) {
    params.set("difficulty", filters.difficulty);
  }
  if (filters.tag) {
    params.set("tag", filters.tag);
  }
  if (filters.solved !== undefined && filters.solved !== null && filters.solved !== "") {
    params.set("solved", String(filters.solved));
  }
  if (filters.page) {
    params.set("page", String(filters.page));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchProblems(filters = {}) {
  try {
    const response = await apiClient.get(`/problems${buildProblemQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取题目列表失败"));
  }
}

export async function fetchProblemDetail(problemRef) {
  try {
    const response = await apiClient.get(`/problems/${encodeURIComponent(problemRef)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取题目详情失败"));
  }
}
