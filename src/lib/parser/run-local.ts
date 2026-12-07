import "server-only";

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { env } from "@/lib/env";
import {
  parsedSyllabusSchema,
  type ParsedSyllabus,
} from "@/lib/validation/parser";

const PARSE_TIMEOUT_MS = 60_000;

/** Clip long PDF cells so Zod max lengths don't fail the whole parse. */
function clipParsedPayload(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const root = value as Record<string, unknown>;
  const assessments = Array.isArray(root.assessments)
    ? root.assessments.map((row) => {
        if (!row || typeof row !== "object") return row;
        const item = row as Record<string, unknown>;
        return {
          ...item,
          name:
            typeof item.name === "string" ? item.name.slice(0, 200) : item.name,
          source_quote:
            typeof item.source_quote === "string"
              ? item.source_quote.slice(0, 500)
              : item.source_quote,
        };
      })
    : root.assessments;
  return {
    ...root,
    course_title:
      typeof root.course_title === "string"
        ? root.course_title.slice(0, 200)
        : root.course_title,
    grading_notes:
      typeof root.grading_notes === "string"
        ? root.grading_notes.slice(0, 500)
        : root.grading_notes,
    assessments,
  };
}

function validateParsed(json: unknown): ParsedSyllabus {
  const parsed = parsedSyllabusSchema.safeParse(clipParsedPayload(json));
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "The parser output failed validation.",
    );
  }
  return parsed.data;
}

function pythonBin(repoRoot: string): string | null {
  const win = path.join(repoRoot, "parser", ".venv", "Scripts", "python.exe");
  const unix = path.join(repoRoot, "parser", ".venv", "bin", "python");
  if (existsSync(win)) return win;
  if (existsSync(unix)) return unix;
  return null;
}

function parseApiUrl(): string | null {
  if (process.env.PARSE_API_URL) return process.env.PARSE_API_URL;
  // Prefer the public site URL. VERCEL_URL is the deployment hostname and
  // often sits behind Vercel Authentication, which returns HTML to server
  // fetches — that showed up as "isn't JSON" on confirm/parse.
  if (process.env.VERCEL || process.env.VERCEL_URL) {
    return `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/api/parse`;
  }
  return null;
}

function parseRequestHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    "content-type": "application/pdf",
  };
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypass) {
    headers["x-vercel-protection-bypass"] = bypass;
  }
  return headers;
}

async function runViaHttp(pdfBytes: Buffer): Promise<ParsedSyllabus> {
  const url = parseApiUrl();
  if (!url) {
    throw new Error(
      "Parser isn't installed. From the repo: python -m venv parser/.venv && parser/.venv/Scripts/pip install -r parser/requirements.txt",
    );
  }

  const response = await fetch(url, {
    method: "POST",
    headers: parseRequestHeaders(),
    body: new Uint8Array(pdfBytes),
    signal: AbortSignal.timeout(PARSE_TIMEOUT_MS),
  });

  const raw = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    const hint = raw.trimStart().startsWith("<")
      ? " Got an HTML page instead (often Vercel auth or a wrong URL)."
      : ` First bytes: ${JSON.stringify(raw.slice(0, 120))}`;
    throw new Error(
      `The parser returned something that isn't JSON (HTTP ${response.status}).${hint}`,
    );
  }

  if (!response.ok) {
    const message =
      typeof json === "object" &&
      json &&
      "error" in json &&
      typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `The parser HTTP call failed (${response.status}).`;
    throw new Error(message);
  }

  return validateParsed(json);
}

async function runViaSpawn(pdfPath: string): Promise<ParsedSyllabus> {
  const repoRoot = process.cwd();
  const python = pythonBin(repoRoot);
  if (!python) {
    throw new Error("no local python");
  }

  const raw = await new Promise<string>((resolve, reject) => {
    const child = spawn(python, ["-m", "parser.baseline", pdfPath], {
      cwd: repoRoot,
      env: { ...process.env, PYTHONUTF8: "1" },
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The parser timed out."));
    }, PARSE_TIMEOUT_MS);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(
          new Error(
            stderr.trim() || `The parser exited with code ${code ?? "?"}.`,
          ),
        );
        return;
      }
      resolve(stdout);
    });
  });

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("The parser returned something that isn't JSON.");
  }

  return validateParsed(json);
}

/** Runs the rules baseline on PDF bytes (local venv, else Vercel /api/parse). */
export async function runLocalBaseline(pdfPath: string): Promise<ParsedSyllabus> {
  const repoRoot = process.cwd();
  if (pythonBin(repoRoot)) {
    return runViaSpawn(pdfPath);
  }
  const bytes = await import("node:fs/promises").then((fs) =>
    fs.readFile(pdfPath),
  );
  return runViaHttp(bytes);
}

/** Same as runLocalBaseline but from an in-memory PDF (avoids a second read). */
export async function runBaselineOnBytes(pdfBytes: Buffer): Promise<ParsedSyllabus> {
  const repoRoot = process.cwd();
  if (pythonBin(repoRoot)) {
    const tempRoot = await mkdtemp(path.join(tmpdir(), "termly-parse-"));
    const pdfPath = path.join(tempRoot, "outline.pdf");
    try {
      await writeFile(pdfPath, pdfBytes);
      return await runViaSpawn(pdfPath);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  }
  return runViaHttp(pdfBytes);
}
