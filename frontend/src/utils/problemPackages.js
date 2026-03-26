function normalizeNewlines(value) {
  return String(value ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function readOptionalString(payload, field) {
  const value = payload?.[field];
  return value === undefined || value === null ? null : String(value);
}

function readRequiredString(payload, field, packageKey) {
  const value = readOptionalString(payload, field);
  if (!value || !value.trim()) {
    throw new Error(`${packageKey}: 缺少字段 ${field}`);
  }
  return value.trim();
}

function readStatementBlock(value) {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value === "object" && value !== null) {
    return String(value.value ?? "");
  }
  return String(value);
}

function looksLikeHtml(value) {
  return /<[a-zA-Z/][^>]*>/.test(String(value ?? ""));
}

function mergeDescriptionAndHint(description, hint) {
  if (!hint) {
    return description;
  }
  if (looksLikeHtml(description) || looksLikeHtml(hint)) {
    return `${description}<hr /><h3>提示</h3>${hint}`;
  }
  return `${description}\n\n提示：\n${hint}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function serializeStatementBlock(value) {
  if (looksLikeHtml(value)) {
    return { format: "html", value };
  }
  return {
    format: "html",
    value: `<p>${escapeHtml(value).replaceAll("\n", "<br />")}</p>`,
  };
}

function slugifyToken(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

function buildProblemSlug(payload, packageKey) {
  const explicitSlug = readOptionalString(payload, "slug");
  if (explicitSlug?.trim()) {
    return explicitSlug.trim();
  }
  const displaySlug = slugifyToken(readOptionalString(payload, "display_id"));
  if (displaySlug) {
    return displaySlug;
  }
  const titleSlug = slugifyToken(readOptionalString(payload, "title"));
  if (titleSlug) {
    return titleSlug;
  }
  const fallback = slugifyToken(packageKey.split("/").pop());
  if (fallback) {
    return fallback;
  }
  throw new Error(`${packageKey}: 无法生成 slug`);
}

function buildSamples(payload) {
  return (payload.samples ?? [])
    .map((item) => ({
      input: String(item?.input ?? ""),
      output: String(item?.output ?? ""),
    }))
    .filter((item) => item.input || item.output);
}

async function readJsonFile(file, packageKey) {
  try {
    return JSON.parse(await file.text());
  } catch (_) {
    throw new Error(`${packageKey}: problem.json 不是合法 JSON`);
  }
}

function buildFileMap(fileList) {
  const fileMap = new Map();
  for (const file of Array.from(fileList ?? [])) {
    const relativePath = (file.webkitRelativePath || file.name).replace(/^\/+/, "");
    if (!relativePath) {
      continue;
    }
    fileMap.set(relativePath, file);
  }
  return fileMap;
}

function findPackageDirectories(fileMap) {
  return [...fileMap.keys()]
    .filter((relativePath) => relativePath.endsWith("/problem.json") || relativePath === "problem.json")
    .map((relativePath) => relativePath.slice(0, -"/problem.json".length))
    .sort();
}

export async function readProblemPackagesFromFileList(fileList) {
  const fileMap = buildFileMap(fileList);
  const packageDirs = findPackageDirectories(fileMap);
  if (!packageDirs.length) {
    throw new Error("选中的目录里没有找到 problem.json");
  }

  const items = [];
  for (const packageKey of packageDirs) {
    const problemFile = fileMap.get(packageKey ? `${packageKey}/problem.json` : "problem.json");
    const rawPayload = await readJsonFile(problemFile, packageKey);
    const samples = buildSamples(rawPayload);
    const samplePairs = new Set(samples.map((item) => `${normalizeNewlines(item.input)}\n<<<OJ>>>\n${normalizeNewlines(item.output)}`));
    const testCases = [];

    for (const testcaseEntry of rawPayload.test_case_score ?? []) {
      const inputName = readRequiredString(testcaseEntry, "input_name", packageKey);
      const outputName = readRequiredString(testcaseEntry, "output_name", packageKey);
      const inputFile = fileMap.get(packageKey ? `${packageKey}/testcase/${inputName}` : `testcase/${inputName}`);
      const outputFile = fileMap.get(packageKey ? `${packageKey}/testcase/${outputName}` : `testcase/${outputName}`);

      if (!inputFile) {
        throw new Error(`${packageKey}: 缺少测试点输入文件 ${inputName}`);
      }
      if (!outputFile) {
        throw new Error(`${packageKey}: 缺少测试点输出文件 ${outputName}`);
      }

      const inputData = await inputFile.text();
      const expectedOutput = await outputFile.text();
      const pairKey = `${normalizeNewlines(inputData)}\n<<<OJ>>>\n${normalizeNewlines(expectedOutput)}`;
      testCases.push({
        input_data: inputData,
        expected_output: expectedOutput,
        is_sample: samplePairs.has(pairKey),
      });
    }

    if (!testCases.length) {
      throw new Error(`${packageKey}: 没有可导入的测试点`);
    }

    items.push({
      title: readRequiredString(rawPayload, "title", packageKey),
      slug: buildProblemSlug(rawPayload, packageKey),
      domjudge_problem_id: readOptionalString(rawPayload, "domjudge_problem_id") ?? readOptionalString(rawPayload, "display_id"),
      source: readOptionalString(rawPayload, "source"),
      description: mergeDescriptionAndHint(readStatementBlock(rawPayload.description), readStatementBlock(rawPayload.hint)),
      input_description: readStatementBlock(rawPayload.input_description),
      output_description: readStatementBlock(rawPayload.output_description),
      sample_input: samples[0]?.input ?? testCases[0].input_data,
      sample_output: samples[0]?.output ?? testCases[0].expected_output,
      difficulty: String(rawPayload.difficulty ?? "easy").toLowerCase(),
      tags: (rawPayload.tags ?? []).map((tag) => String(tag).trim()).filter(Boolean),
      time_limit_ms: Number(rawPayload.time_limit ?? 1000),
      memory_limit_mb: Number(rawPayload.memory_limit ?? 128),
      test_cases: testCases,
    });
  }

  return { items };
}

function sortTestCaseKeys(left, right) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

export async function readTestCasesFromFileList(fileList, options = {}) {
  const fileMap = buildFileMap(fileList);
  const stems = new Map();
  const sampleInput = normalizeNewlines(options.sampleInput ?? "");
  const sampleOutput = normalizeNewlines(options.sampleOutput ?? "");

  for (const [relativePath, file] of fileMap.entries()) {
    if (relativePath.endsWith(".in")) {
      const stem = relativePath.slice(0, -3);
      stems.set(stem, { ...(stems.get(stem) ?? {}), inputFile: file, inputPath: relativePath });
    } else if (relativePath.endsWith(".out")) {
      const stem = relativePath.slice(0, -4);
      stems.set(stem, { ...(stems.get(stem) ?? {}), outputFile: file, outputPath: relativePath });
    }
  }

  const testCases = [];
  for (const stem of [...stems.keys()].sort(sortTestCaseKeys)) {
    const item = stems.get(stem);
    if (!item?.inputFile || !item?.outputFile) {
      continue;
    }
    const inputData = await item.inputFile.text();
    const expectedOutput = await item.outputFile.text();
    testCases.push({
      input_data: inputData,
      expected_output: expectedOutput,
      is_sample: normalizeNewlines(inputData) === sampleInput && normalizeNewlines(expectedOutput) === sampleOutput,
    });
  }

  if (!testCases.length) {
    throw new Error("选中的目录里没有找到成对的 .in / .out 测试点文件。");
  }

  return testCases;
}

function buildPackageJson(problem) {
  const orderedTestCases = [...(problem.test_cases ?? [])].sort((left, right) => left.id - right.id);
  const sampleCases = orderedTestCases.filter((testCase) => testCase.is_sample);
  const samples = sampleCases.length
    ? sampleCases.map((testCase) => ({ input: testCase.input_data, output: testCase.expected_output }))
    : [{ input: problem.sample_input ?? "", output: problem.sample_output ?? "" }];

  return {
    display_id: problem.domjudge_problem_id || problem.slug,
    slug: problem.slug,
    domjudge_problem_id: problem.domjudge_problem_id,
    title: problem.title,
    description: serializeStatementBlock(problem.description),
    tags: [...(problem.tags ?? [])],
    difficulty: problem.difficulty,
    input_description: serializeStatementBlock(problem.input_description),
    output_description: serializeStatementBlock(problem.output_description),
    test_case_score: orderedTestCases.map((_, index) => ({
      score: 100,
      input_name: `${index + 1}.in`,
      output_name: `${index + 1}.out`,
    })),
    hint: { format: "html", value: "" },
    time_limit: problem.time_limit_ms,
    memory_limit: problem.memory_limit_mb,
    samples,
    template: {},
    spj: null,
    rule_type: "ACM",
    source: problem.source || "",
    answers: [],
  };
}

function chooseDirectoryName(problem) {
  return slugifyToken(problem.slug) || String(problem.id || problem.domjudge_problem_id || problem.title || "problem");
}

async function writeTextFile(directoryHandle, name, content) {
  const fileHandle = await directoryHandle.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export function canWriteProblemPackages() {
  return getProblemPackageWriteSupport().supported;
}

export function getProblemPackageWriteSupport() {
  if (typeof window === "undefined") {
    return {
      supported: false,
      reason: "missing_window",
      message: "当前环境未提供浏览器目录写入能力。",
    };
  }

  if (typeof window.showDirectoryPicker === "function") {
    return {
      supported: true,
      reason: null,
      message: "",
    };
  }

  if (window.isSecureContext === false) {
    return {
      supported: false,
      reason: "insecure_context",
      message: "当前环境不支持直接写目录，请直接下载 zip 模板。",
    };
  }

  if (window.self !== window.top) {
    return {
      supported: false,
      reason: "embedded_context",
      message: "当前页面运行在受限嵌入环境中，浏览器未开放目录写入。请直接下载 zip 模板。",
    };
  }

  return {
    supported: false,
    reason: "unsupported_api",
    message: "当前浏览器环境未提供目录写入 API，请直接下载 zip 模板。",
  };
}

export async function writeProblemPackagesToDirectory(items, rootName = "oj-problem-packages") {
  const support = getProblemPackageWriteSupport();
  if (!support.supported) {
    throw new Error(support.message);
  }

  const rootHandle = await window.showDirectoryPicker({ mode: "readwrite" });
  const targetHandle = await rootHandle.getDirectoryHandle(rootName, { create: true });

  for (const problem of items) {
    const directoryName = chooseDirectoryName(problem);
    const packageHandle = await targetHandle.getDirectoryHandle(directoryName, { create: true });
    const testcaseHandle = await packageHandle.getDirectoryHandle("testcase", { create: true });
    const orderedTestCases = [...(problem.test_cases ?? [])].sort((left, right) => left.id - right.id);
    const packageJson = buildPackageJson(problem);

    await writeTextFile(packageHandle, "problem.json", `${JSON.stringify(packageJson, null, 2)}\n`);

    for (const [index, testCase] of orderedTestCases.entries()) {
      await writeTextFile(testcaseHandle, `${index + 1}.in`, testCase.input_data ?? "");
      await writeTextFile(testcaseHandle, `${index + 1}.out`, testCase.expected_output ?? "");
    }
  }

  return rootName;
}
