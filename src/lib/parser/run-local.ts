import "server-only";

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import {
  parsedSyllabusSchema,
  type ParsedSyllabus,
} from "@/lib/validation/parser";

const PARSE_TIMEOUT_MS = 60_000;

function pythonBin(repoRoot: string): string | null {
  const win = path.join(repoRoot, "parser", ".venv", "Scripts", "python.exe");
  const unix = path.join(repoRoot, "parser", ".venv", "bin", "python");
  if (existsSync(win)) return win;
  if (existsSync(unix)) return unix;
  return null;
}

/**
 * Runs the rules baseline on a local PDF path. Throws a short message the
 * UI can show; Zod rejection means the parse is unusable.
 */
export async function runLocalBaseline(pdfPath: string): Promise<ParsedSyllabus> {
  const repoRoot = process.cwd();
  const python = pythonBin(repoRoot);
  if (!python) {
    throw new Error(
      "Parser isn't installed. From the repo: python -m venv parser/.venv && parser/.venv/Scripts/pip install -r parser/requirements.txt",
    );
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

  const parsed = parsedSyllabusSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "The parser output failed validation.",
    );
  }

  return parsed.data;
}
