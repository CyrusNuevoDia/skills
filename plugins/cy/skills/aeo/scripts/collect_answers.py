# /// script
# requires-python = ">=3.11"
# dependencies = ["openai", "anthropic", "google-genai", "httpx"]
# ///
"""Ask each AI engine every prompt through its first-party SDK and save the answers, so nobody pastes anything.

Usage: uv run collect_answers.py aeo [--engines chatgpt,gemini,claude] [--ids p01,p02] [--out aeo/answers]
                                     [--model claude=claude-opus-5-5] [--effort chatgpt=medium] [--force]

Reads aeo/prompts.md and writes aeo/answers/<engine>/<id>.md, one fresh API call with web search per answer.
All engines run at once, each capped at its own number of requests in flight (CONCURRENCY), since every
provider rate-limits separately. Existing answers are kept unless --force, so a rerun only fills the gaps.
Failures are listed at the end and make the script exit 1.

Auth: OPENAI_API_KEY for ChatGPT, GEMINI_API_KEY for Gemini, and ANTHROPIC_API_KEY or an `ant auth login`
profile for Claude.
"""
import argparse
import asyncio
import os
import re
import sys

import httpx
from anthropic import AsyncAnthropic
from google import genai
from google.genai import types
from openai import AsyncOpenAI

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score_answers import load_prompts  # noqa: E402

SUFFIX = "\n\nAnswer as you would for a user asking this. Search the web if you would normally. End with the URLs you used."
MODELS = {"chatgpt": "gpt-6.2-sol", "gemini": "gemini-4-neon", "claude": "claude-sonnet-5-5"}
EFFORTS = {"chatgpt": "low", "gemini": "low", "claude": "medium"}
CONCURRENCY = {"chatgpt": 16, "gemini": 8, "claude": 16}
GEMINI_REDIRECT = re.compile(r"https://vertexaisearch\.cloud\.google\.com/grounding-api-redirect/[\w=-]+")


def with_sources(text, urls):
    # Engines attach citations outside the text; list the ones the text doesn't already show so the scorer sees them.
    extra = [url for url in dict.fromkeys(urls) if url and url not in text]
    return text + ("\n\nSources cited:\n" + "\n".join(f"- {url}" for url in extra) if extra else "")


async def ask_chatgpt(prompt, model, effort):
    response = await openai_client().responses.create(
        model=model, input=prompt, reasoning={"effort": effort}, tools=[{"type": "web_search"}])
    urls = [annotation.url for item in response.output if item.type == "message" for part in item.content
            for annotation in getattr(part, "annotations", None) or [] if annotation.type == "url_citation"]
    return with_sources(response.output_text.strip(), urls)


async def ask_claude(prompt, model, effort):
    messages = [{"role": "user", "content": prompt}]
    blocks = []
    # Long searches can stop with pause_turn; sending the partial turn back lets Claude finish it.
    for _ in range(5):
        message = await anthropic_client().messages.create(
            model=model, max_tokens=8000, messages=messages, thinking={"type": "adaptive"},
            output_config={"effort": effort},
            tools=[{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}])
        blocks += message.content
        if message.stop_reason != "pause_turn":
            break
        messages = [messages[0], {"role": "assistant", "content": blocks}]
    text_blocks = [block for block in blocks if block.type == "text"]
    urls = [citation.url for block in text_blocks for citation in block.citations or [] if getattr(citation, "url", None)]
    return with_sources("".join(block.text for block in text_blocks).strip(), urls)


async def ask_gemini(prompt, model, effort):
    response = await gemini_client().aio.models.generate_content(
        model=model, contents=prompt,
        config=types.GenerateContentConfig(
            tools=[types.Tool(google_search=types.GoogleSearch())],
            thinking_config=types.ThinkingConfig(thinking_level=effort)))
    metadata = response.candidates[0].grounding_metadata if response.candidates else None
    urls = [chunk.web.uri for chunk in (metadata.grounding_chunks or []) if chunk.web] if metadata else []
    return await resolve_gemini_links(with_sources((response.text or "").strip(), urls))


async def resolve_gemini_links(text):
    # Gemini cites through Google redirect links, which would hide every cited domain from the scorer.
    links = list(dict.fromkeys(GEMINI_REDIRECT.findall(text)))
    async with httpx.AsyncClient(follow_redirects=False, timeout=15) as client:
        responses = await asyncio.gather(*(client.head(link) for link in links), return_exceptions=True)
    for link, response in zip(links, responses):
        if isinstance(response, httpx.Response) and response.headers.get("location"):
            text = text.replace(link, response.headers["location"])
    return text


# Clients are created on first use, so a run that skips an engine never needs that engine's credentials.
_clients = {}


def openai_client():
    return _clients.setdefault("openai", AsyncOpenAI(max_retries=4))


def anthropic_client():
    return _clients.setdefault("anthropic", AsyncAnthropic(max_retries=4))


def gemini_client():
    return _clients.setdefault("gemini", genai.Client(http_options=types.HttpOptions(
        retry_options=types.HttpRetryOptions(attempts=5))))


ASK = {"chatgpt": ask_chatgpt, "gemini": ask_gemini, "claude": ask_claude}


async def run(jobs, models, efforts):
    limits = {engine: asyncio.Semaphore(n) for engine, n in CONCURRENCY.items()}
    failures = []

    async def one(engine, pid, prompt, path):
        async with limits[engine]:
            try:
                text = await ASK[engine](prompt + SUFFIX, models[engine], efforts[engine])
                if not text:
                    raise RuntimeError("empty answer")
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text + "\n")
                print(f"ok    {engine}/{pid}", file=sys.stderr)
            except Exception as error:  # noqa: BLE001 - report every failure and keep going
                failures.append(f"{engine}/{pid}")
                print(f"FAIL  {engine}/{pid}: {str(error).splitlines()[0] if str(error) else repr(error)}", file=sys.stderr)

    await asyncio.gather(*(one(*job) for job in jobs))
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder")
    parser.add_argument("--engines", default="chatgpt,gemini,claude")
    parser.add_argument("--ids", help="comma-separated prompt ids (default: every prompt)")
    parser.add_argument("--out", help="answers folder (default: <folder>/answers)")
    parser.add_argument("--model", action="append", default=[], help="engine=model, repeatable")
    parser.add_argument("--effort", action="append", default=[], help="engine=level, repeatable")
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
    if "gemini" in engines and not (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")):
        sys.exit("Gemini needs GEMINI_API_KEY in the environment (or leave it out with --engines chatgpt,claude)")
    models = dict(MODELS, **dict(pair.split("=", 1) for pair in args.model))
    efforts = dict(EFFORTS, **dict(pair.split("=", 1) for pair in args.effort))
    out = args.out or os.path.join(args.folder, "answers")

    jobs = [(e, i, prompts[i]["prompt"], os.path.join(out, e, f"{i}.md")) for e in engines for i in ids]
    jobs = [job for job in jobs if args.force or not os.path.exists(job[3])]
    print(f"Asking {len(jobs)} questions ({', '.join(f'{e}: {models[e]} {efforts[e]}' for e in engines)})", file=sys.stderr)
    failures = asyncio.run(run(jobs, models, efforts))
    if failures:
        sys.exit(f"\n{len(failures)} of {len(jobs)} failed; rerun the same command to retry only those.")


if __name__ == "__main__":
    main()
