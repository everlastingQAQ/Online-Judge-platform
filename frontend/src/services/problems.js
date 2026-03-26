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
  if (filters.page_size) {
    params.set("page_size", String(filters.page_size));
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

function buildDiscussionQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.page) {
    params.set("page", String(filters.page));
  }
  if (filters.page_size) {
    params.set("page_size", String(filters.page_size));
  }
  if (filters.sort) {
    params.set("sort", String(filters.sort));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchProblemDiscussion(problemRef, filters = {}) {
  try {
    const response = await apiClient.get(`/problems/${encodeURIComponent(problemRef)}/discussion${buildDiscussionQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取讨论区失败"));
  }
}

export async function fetchProblemDiscussionOverview(filters = {}) {
  try {
    const params = new URLSearchParams();
    if (filters.page) {
      params.set("page", String(filters.page));
    }
    if (filters.page_size) {
      params.set("page_size", String(filters.page_size));
    }
    if (filters.q?.trim()) {
      params.set("q", filters.q.trim());
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    const response = await apiClient.get(`/problem-discussions${query}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取讨论广场失败"));
  }
}

export async function createProblemDiscussionComment(problemRef, payload) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "发表评论失败"));
  }
}

export async function updateProblemDiscussionComment(problemRef, commentId, payload) {
  try {
    const response = await apiClient.patch(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新评论失败"));
  }
}

export async function deleteProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.delete(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "删除评论失败"));
  }
}

export async function hideProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/hide`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "隐藏评论失败"));
  }
}

export async function unhideProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/unhide`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "恢复评论失败"));
  }
}

export async function likeProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/like`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "点赞失败"));
  }
}

export async function unlikeProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/unlike`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "取消点赞失败"));
  }
}

export async function pinProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/pin`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "置顶失败"));
  }
}

export async function unpinProblemDiscussionComment(problemRef, commentId) {
  try {
    const response = await apiClient.post(`/problems/${encodeURIComponent(problemRef)}/discussion/comments/${commentId}/unpin`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "取消置顶失败"));
  }
}
