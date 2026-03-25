export function getContestProblemLabel(index) {
  let value = index + 1;
  let label = "";

  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }

  return label;
}

export function buildContestProblemPath(contestId, problemLabel) {
  return `/contest/${encodeURIComponent(contestId)}/problem/${encodeURIComponent(problemLabel)}`;
}
