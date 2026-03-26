import { apiClient, extractApiError } from "./api";

function buildBlogQuery(filters = {}) {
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
  if (filters.q?.trim()) {
    params.set("q", filters.q.trim());
  }
  if (filters.author_id) {
    params.set("author_id", String(filters.author_id));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchBlogs(filters = {}) {
  try {
    const response = await apiClient.get(`/blogs${buildBlogQuery(filters)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取博客列表失败"));
  }
}

export async function fetchBlogDetail(postId) {
  try {
    const response = await apiClient.get(`/blogs/${postId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "获取博客详情失败"));
  }
}

export async function createBlogPost(payload) {
  try {
    const response = await apiClient.post("/blogs", payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "发布博客失败"));
  }
}

export async function updateBlogPost(postId, payload) {
  try {
    const response = await apiClient.patch(`/blogs/${postId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新博客失败"));
  }
}

export async function deleteBlogPost(postId) {
  try {
    const response = await apiClient.delete(`/blogs/${postId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "删除博客失败"));
  }
}

export async function likeBlogPost(postId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/like`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "点赞博客失败"));
  }
}

export async function unlikeBlogPost(postId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/unlike`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "取消点赞博客失败"));
  }
}

export async function pinBlogPost(postId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/pin`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "置顶博客失败"));
  }
}

export async function unpinBlogPost(postId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/unpin`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "取消置顶博客失败"));
  }
}

export async function createBlogComment(postId, payload) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/comments`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "发表评论失败"));
  }
}

export async function updateBlogComment(postId, commentId, payload) {
  try {
    const response = await apiClient.patch(`/blogs/${postId}/comments/${commentId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "更新评论失败"));
  }
}

export async function deleteBlogComment(postId, commentId) {
  try {
    const response = await apiClient.delete(`/blogs/${postId}/comments/${commentId}`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "删除评论失败"));
  }
}

export async function hideBlogComment(postId, commentId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/comments/${commentId}/hide`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "隐藏评论失败"));
  }
}

export async function unhideBlogComment(postId, commentId) {
  try {
    const response = await apiClient.post(`/blogs/${postId}/comments/${commentId}/unhide`);
    return response.data;
  } catch (error) {
    throw new Error(extractApiError(error, "恢复评论失败"));
  }
}
