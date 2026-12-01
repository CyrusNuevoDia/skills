#!/usr/bin/env python3
"""Ask each AI engine every prompt through its CLI and save the answers, so nobody pastes anything.

Usage: python3 collect_answers.py aeo [--engines chatgpt,gemini,claude] [--ids p01,p02]
                                      [--out aeo/answers] [--model claude=claude-opus-5-5]
                                      [--effort chatgpt=medium] [--jobs 4] [--force]
Reads aeo/prompts.md and writes aeo/answers/<engine>/<id>.md, one fresh API call with web search per answer.
Existing answers are kept unless --force, so a rerun only fills the gaps. Failures are listed at the end and
make the script exit 1.

Engines and the CLIs they need (each one's skill covers install and auth):
  chatgpt  openai   (gpt-cli skill, OPENAI_API_KEY)
  gemini   gemini-api (gemini-cli skill)
  claude   ant      (claude-cli skill, ANTHROPIC_API_KEY or `ant auth login`)
"""
import argparse
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score_answers import load_prompts  # noqa: E402

SUFFIX = "\n\nAnswer as you would for a user asking this. Search the web if you would normally. End with the URLs you used."
MODELS = {"chatgpt": "gpt-6.2-sol", "gemini": "gemini-4-neon", "claude": "claude-sonnet-5-5"}
EFFORTS = {"chatgpt": "low", "gemini": "low", "claude": "medium"}
GEMINI_REDIRECT = re.compile(r"https://vertexaisearch\.cloud\.google\.com/grounding-api-redirect/[\w=-]+")


def command(engine, model, effort, prompt_file):
    if engine == "chatgpt":
        return ["openai", "responses", "create", "--model", model, "--reasoning.effort", effort,
                "--tool", "{type: web_search}", "--input", "@-", "--answer-only"], True
    if engine == "gemini":
        return ["gemini-api", "generate", "--stdin", "-m", model,
                "--body", json.dumps({"tools": [{"type": "google_search"}], "generation_config": {"thinking_level": effort}})], True
    # ant reads stdin as the request body, not the prompt, so the prompt goes in through an @file reference.
    return ["ant", "messages", "create", "--model", model, "--max-tokens", "8000",
            "--thinking", "{type: adaptive}", "--output-config", json.dumps({"effort": effort}),
            "--tool", "{type: web_search_20250305, name: web_search, max_uses: 5}",
            "--message", json.dumps({"role": "user", "content": f"@{prompt_file}"}), "--format", "json"], False


def claude_text(raw):
    # A searched answer arrives as many text blocks with citations attached, so join them and list the sources.
    message = json.loads(raw)
    blocks = [block for block in message.get("content", []) if block.get("type") == "text"]
    text = "".join(block["text"] for block in blocks).strip()
    urls = []
    for block in blocks:
        for citation in block.get("citations") or []:
            url = citation.get("url")
            if url and url not in urls and url not in text:
                urls.append(url)
    return text + ("\n\nSources cited:\n" + "\n".join(f"- {url}" for url in urls) if urls else "")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def resolve_gemini_links(text):
    # Gemini cites through Google redirect links, which would hide every cited domain from the scorer.
    opener = urllib.request.build_opener(NoRedirect)
    for link in set(GEMINI_REDIRECT.findall(text)):
        try:
            opener.open(urllib.request.Request(link, method="HEAD"), timeout=15)
        except urllib.error.HTTPError as error:
            if error.headers.get("Location"):
                text = text.replace(link, error.headers["Location"])
        except (urllib.error.URLError, TimeoutError):
            pass
    return text


def ask(engine, model, effort, prompt, path):
    with tempfile.TemporaryDirectory() as clean:
        prompt_file = os.path.join(clean, "prompt.txt")
        with open(prompt_file, "w", encoding="utf-8") as f:
            f.write(prompt + SUFFIX)
        argv, prompt_on_stdin = command(engine, model, effort, prompt_file)
        result = subprocess.run(argv, cwd=clean, input=prompt + SUFFIX if prompt_on_stdin else None,
                                capture_output=True, text=True, timeout=600)
    if result.returncode != 0 or not result.stdout.strip():
        raise RuntimeError((result.stderr or result.stdout).strip()[:500] or f"exit {result.returncode}")
    text = claude_text(result.stdout) if engine == "claude" else result.stdout.strip()
    if engine == "gemini":
        text = resolve_gemini_links(text)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder")
    parser.add_argument("--engines", default="chatgpt,gemini,claude")
    parser.add_argument("--ids", help="comma-separated prompt ids (default: every prompt)")
    parser.add_argument("--out", help="answers folder (default: <folder>/answers)")
    parser.add_argument("--model", action="append", default=[], help="engine=model, repeatable")
    parser.add_argument("--effort", action="append", default=[], help="engine=level, repeatable")
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument("--force", action="store_true", help="re-ask prompts that already have an answer")
    args = parser.parse_args()

    prompts = load_prompts(os.path.join(args.folder, "prompts.md"))
    if not prompts:
        sys.exit(f"No prompts found in {args.folder}/prompts.md")
    ids = args.ids.split(",") if args.ids else sorted(prompts)
    unknown = [i for i in ids if i not in prompts]
    if unknown:
        sys.exit(f"Unknown prompt ids: {', '.join(unknown)}")
    engines = args.engines.split(",")
    if set(engines) - set(MODELS):
        sys.exit(f"Engines must be among {', '.join(MODELS)}")
    models = dict(MODELS, **dict(pair.split("=", 1) for pair in args.model))
    efforts = dict(EFFORTS, **dict(pair.split("=", 1) for pair in args.effort))
    out = args.out or os.path.join(args.folder, "answers")

    jobs = [(e, i, os.path.join(out, e, f"{i}.md")) for e in engines for i in ids]
    jobs = [job for job in jobs if args.force or not os.path.exists(job[2])]
    print(f"Asking {len(jobs)} questions ({', '.join(f'{e}: {models[e]} {efforts[e]}' for e in engines)})", file=sys.stderr)
    failures = []
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        futures = {pool.submit(ask, e, models[e], efforts[e], prompts[i]["prompt"], path): (e, i) for e, i, path in jobs}
        for future in concurrent.futures.as_completed(futures):
            engine, pid = futures[future]
            try:
                future.result()
                print(f"ok    {engine}/{pid}", file=sys.stderr)
            except Exception as error:  # noqa: BLE001 - report every failure and keep going
                failures.append((engine, pid, str(error)))
                print(f"FAIL  {engine}/{pid}: {str(error).splitlines()[0] if str(error) else repr(error)}", file=sys.stderr)
    if failures:
        print(f"\n{len(failures)} of {len(jobs)} failed; rerun the same command to retry only those.", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
