export function getProblemPublicId(problem) {
  const domjudgeProblemId = String(problem?.domjudge_problem_id ?? "").trim();
  if (domjudgeProblemId) {
    return domjudgeProblemId;
  }

  const publicId = String(problem?.public_id ?? "").trim();
  if (publicId) {
    return publicId;
  }

  const slug = String(problem?.slug ?? "").trim();
  if (slug) {
    return slug;
  }

  return String(problem?.id ?? "").trim();
}

export function buildProblemPath(problem, search = "") {
  const publicId = getProblemPublicId(problem);
  const query = search ? (search.startsWith("?") ? search : `?${search}`) : "";
  return `/problem/${encodeURIComponent(publicId)}${query}`;
}
