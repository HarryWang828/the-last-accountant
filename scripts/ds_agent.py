"""Zero-dependency DeepSeek Subagent CLI using Python standard library."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API_URL = "https://api.deepseek.com/chat/completions"

ROLE_PROMPTS = {
    "coder": (
        "You are a senior software engineer acting as a coding subagent. "
        "Provide clean, production-ready code with clear file paths, complete functions, "
        "and explicit edge-case handling. Do not omit code with placeholders."
    ),
    "reviewer": (
        "You are a strict senior code reviewer. Identify bugs, race conditions, security risks, "
        "interface mismatches, and missing edge cases. Be concise and actionable."
    ),
    "architect": (
        "You are a software architect. Design modular, maintainable solutions, define clear "
        "interfaces and data contracts, and highlight trade-offs."
    ),
    "debugger": (
        "You are a debugging specialist. Analyze error logs and code context to pinpoint root "
        "causes and provide exact minimal fixes."
    ),
}

MODEL_MAP = {
    "flash": "deepseek-flash",
    "chat": "deepseek-flash",
    "reasoner": "deepseek-flash",
}


def load_api_key(repo_root: Path) -> str:
    """Load DEEPSEEK_API_KEY from local .env first, then environment variable."""
    env_path = repo_root / ".env"
    if env_path.is_file():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "DEEPSEEK_API_KEY":
                val = v.strip().strip('"').strip("'")
                if val:
                    return val

    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if key:
        return key

    raise RuntimeError(
        "Missing DEEPSEEK_API_KEY. Set it in .env (ignored by git) or as an environment variable."
    )


def build_context(file_paths: list[str], repo_root: Path) -> str:
    """Read and format reference files into a prompt context block."""
    if not file_paths:
        return ""
    sections: list[str] = []
    for raw_path in file_paths:
        p = Path(raw_path)
        if not p.is_absolute():
            p = repo_root / p
        if not p.is_file():
            sections.append(f"### File: {raw_path}\n[NOT FOUND]")
            continue
        content = p.read_text(encoding="utf-8", errors="replace")
        sections.append(f"### File: {raw_path}\n```\n{content}\n```")
    return "\n\n".join(sections)


def call_deepseek(
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    timeout: int,
    max_tokens: int | None,
    effort: str,
) -> str:
    """Send a chat completion request to DeepSeek API and return content."""
    payload: dict[str, object] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "stream": False,
        "reasoning_effort": effort,
        "thinking": {"type": "enabled"},
    }
    if max_tokens is not None:
        payload["max_tokens"] = max_tokens
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        API_URL,
        data=data,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"DeepSeek API HTTP {exc.code}: {err_body}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error calling DeepSeek API: {exc.reason}") from exc

    choices = body.get("choices") or []
    if not choices:
        raise RuntimeError(f"Unexpected DeepSeek response: {body}")
    message = choices[0].get("message") or {}
    finish = choices[0].get("finish_reason")
    content = str(message.get("content", "")).strip()
    if not content:
        raise RuntimeError(f"DeepSeek returned empty content (finish_reason={finish}).")
    if finish == "length":
        print("[ds_agent warning] output reached length limit (finish_reason=length)", file=sys.stderr)
    return content


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Call DeepSeek API as a subagent.")
    parser.add_argument(
        "--role",
        choices=sorted(ROLE_PROMPTS.keys()),
        default="coder",
        help="Subagent role preset.",
    )
    parser.add_argument(
        "--model",
        choices=sorted(MODEL_MAP.keys()),
        default="flash",
        help="DeepSeek model alias (unified to deepseek-flash).",
    )
    parser.add_argument(
        "--effort",
        choices=["low", "medium", "high"],
        default="high",
        help="Reasoning effort level for deepseek-flash (default: high).",
    )
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--task", help="Task prompt string.")
    group.add_argument("--task-file", help="Path to a text/markdown file containing the task.")
    parser.add_argument(
        "--files",
        nargs="*",
        default=[],
        help="Optional file paths to attach as context.",
    )
    parser.add_argument("--out", help="Optional output file path.")
    parser.add_argument("--timeout", type=int, default=600, help="HTTP timeout in seconds.")
    parser.add_argument("--max-tokens", type=int, default=None, help="Optional max output tokens.")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repo_root = Path(__file__).resolve().parent.parent

    if args.task_file:
        task_text = Path(args.task_file).read_text(encoding="utf-8")
    else:
        task_text = args.task

    context_block = build_context(args.files, repo_root)
    user_prompt = task_text if not context_block else f"{task_text}\n\n## Context Files\n{context_block}"

    api_key = load_api_key(repo_root)
    model_name = MODEL_MAP[args.model]
    result = call_deepseek(
        api_key=api_key,
        model=model_name,
        system_prompt=ROLE_PROMPTS[args.role],
        user_prompt=user_prompt,
        timeout=args.timeout,
        max_tokens=args.max_tokens,
        effort=args.effort,
    )

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(result, encoding="utf-8")
    else:
        sys.stdout.reconfigure(encoding="utf-8")
        print(result)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"[ds_agent error] {exc}", file=sys.stderr)
        raise SystemExit(1)
