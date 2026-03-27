export function formatDateTime(value) {
  if (!value) {
    return "--";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }

  return `${Number(value).toFixed(1)}%`;
}

export function formatDurationMs(value) {
  if (value === null || value === undefined) {
    return "--";
  }

  return `${value} ms`;
}

export function formatMemoryKb(value) {
  if (value === null || value === undefined || Number(value) <= 0) {
    return "--";
  }

  if (value >= 1024) {
    return `${(value / 1024).toFixed(1)} MB`;
  }

  return `${value} KB`;
}

export function formatContestStatus(startTime, endTime) {
  const now = Date.now();
  const start = new Date(startTime).getTime();
  const end = new Date(endTime).getTime();

  if (Number.isNaN(start) || Number.isNaN(end)) {
    return "未知";
  }
  if (now < start) {
    return "未开始";
  }
  if (now > end) {
    return "已结束";
  }
  return "进行中";
}

export function formatLanguage(language) {
  if (language === "c11") {
    return "C11 (GCC 13)";
  }

  if (language === "cpp20") {
    return "C++20 (GCC 13)";
  }

  if (language === "csharp") {
    return "C# (.NET 8)";
  }

  if (language === "go") {
    return "Go 1.22";
  }

  if (language === "java17") {
    return "Java 17 (OpenJDK 17)";
  }

  if (language === "javascript") {
    return "JavaScript (Node 20)";
  }

  if (language === "kotlin") {
    return "Kotlin 2.1";
  }

  if (language === "php") {
    return "PHP 8.3";
  }

  if (language === "python311") {
    return "Python 3.11";
  }

  if (language === "rust") {
    return "Rust 1.77";
  }

  return language;
}
