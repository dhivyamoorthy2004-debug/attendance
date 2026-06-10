#!/usr/bin/env python3
"""
generate_train_sets_from_files.py
==================================
Generate LLM fine-tuning training datasets from one or more text-based files.

Uses LiteLLM to connect to a local or remote OpenAI-compatible model and
produces a JSONL file where every line is a structured training example.

Developed by Ananthan Cloud Solutions Private Limited (ACS).

Usage (quick reference)
-----------------------
    # Basic — 10 examples from one file
    python generate_train_sets_from_files.py --files data.md

    # Multiple files, custom output, more examples
    python generate_train_sets_from_files.py --files file1.txt file2.md \\
        --output my_dataset.jsonl --num-examples 20

    # Different model / endpoint
    python generate_train_sets_from_files.py --files data.txt \\
        --model gpt-4o --base-url https://api.openai.com/v1

    # Parallel generation (8 workers)
    python generate_train_sets_from_files.py --files data.md \\
        --num-examples 50 --parallel --workers 8

    # Custom JSON schema for output structure
    python generate_train_sets_from_files.py --files data.md --schema schema.json

    # Verbose debug output and save failed examples
    python generate_train_sets_from_files.py --files data.md \\
        --failed-file failed.jsonl --verbose
"""

import os
import sys
import json
import argparse
import logging
import concurrent.futures
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import dotenv

dotenv.load_dotenv()  # Load environment variables from .env if present

# ============================================================
#  CONFIGURATION SECTION — edit this block to change defaults
# ============================================================

# --- Input files ---------------------------------------------------------
DEFAULT_INPUT_FILES = ["./data/input/memories_to_store_long_term.md"]

# --- Output file ---------------------------------------------------------
DEFAULT_OUTPUT_FILE:  str = "./data/output/training_data.jsonl"
DEFAULT_NUM_EXAMPLES: int = 10

# --- Parallel generation -------------------------------------------------
PARALLEL_GENERATION: bool = True   # Set True to enable by default
PARALLEL_WORKERS:    int  = 3       # Number of concurrent threads

# --- Output JSON structure -----------------------------------------------
# Keys used in every generated training example.
# You can rename keys or add new ones here; the model will be instructed
# to produce exactly this shape.
OUTPUT_STRUCTURE: dict = {
    # "system": "",   # system / context message
    "user":   "",   # user turn (question / prompt)
    "assis":  "",   # assistant response
}

# --- Optional JSON Schema for structured-output endpoints ----------------
# Set to None to fall back to plain "json_object" mode.
# When set, the dict is forwarded to the model as a response_format schema.
# Example:
DEFAULT_JSON_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["system", "user", "assis"],
    "properties": {
        # "system": {"type": "string"},
        "user":   {"type": "string"},
        "assis":  {"type": "string"},
    },
}
# DEFAULT_JSON_SCHEMA: Optional[dict] = None

# --- API / Model ---------------------------------------------------------
DEFAULT_BASE_URL: str = "http://127.0.0.1:1234/v1"   # LM Studio / Ollama / etc.
DEFAULT_MODEL:    str = "openai/google/gemma-4-e4b"   # LiteLLM needs the provider prefix
#                                                       # for custom base URLs.
#                                                       # Change to "google/gemma-4-e4b"
#                                                       # if your endpoint expects it.

# --- Model hyper-parameters ----------------------------------------------
MODEL_PARAMS: dict = {
    "temperature": 0.7,
    "max_tokens":  8192,
    "top_p":       0.9,
    # "frequency_penalty": 0.0,
    # "presence_penalty":  0.0,
}

# --- Failed example handling ---------------------------------------------
SAVE_FAILED_EXAMPLES: bool = True
DEFAULT_FAILED_FILE:  str  = "failed_examples.jsonl"

# --- Logging -------------------------------------------------------------
LOG_LEVEL:  int = logging.INFO
LOG_FORMAT: str = "%(asctime)s [%(levelname)s] %(message)s"

# --- System prompt sent to the model with every request ------------------
GENERATION_SYSTEM_PROMPT: str = (
    "You are an expert training-data generator for large language models. "
    "Given a source text you generate high-quality, diverse training examples. "
    "Each example must be a single valid JSON object — no markdown fences, "
    "no extra text, no comments."
)

# --- Supported file formats ----------------------------------------------
# To add PDF / Word support install the optional packages below and uncomment
# the corresponding entries.
#   pip install pypdf2          # PDF
#   pip install python-docx     # .docx
#   pip install openpyxl        # .xlsx
SUPPORTED_FORMATS: dict = {
    ".txt":   "text",
    ".md":    "markdown",
    ".json":  "json",
    ".jsonl": "jsonl",
    ".csv":   "csv",
    ".yaml":  "yaml",
    ".yml":   "yaml",
    ".html":  "html",
    ".xml":   "xml",
    ".rst":   "rst",
    ".log":   "text",
    # ".pdf":   "pdf",    # requires: pip install pypdf2
    # ".docx":  "docx",   # requires: pip install python-docx
    # ".xlsx":  "xlsx",   # requires: pip install openpyxl
}

# ============================================================
#  END OF CONFIGURATION SECTION
# ============================================================


# ---------------------------------------------------------------------------
#  Logging setup
# ---------------------------------------------------------------------------

def _setup_logging(level: int = LOG_LEVEL) -> logging.Logger:
    logging.basicConfig(level=level, format=LOG_FORMAT)
    return logging.getLogger("train_gen")


logger = _setup_logging()


# ---------------------------------------------------------------------------
#  File reading
# ---------------------------------------------------------------------------

def read_source_file(file_path: str) -> str:
    """Return the text content of a supported source file.

    Args:
        file_path: Absolute or relative path to the source file.

    Returns:
        File contents as a plain string.

    Raises:
        FileNotFoundError: The path does not exist.
        ValueError: The file extension is not in SUPPORTED_FORMATS.
    """
    path = Path(file_path).resolve()
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    suffix = path.suffix.lower()
    if suffix not in SUPPORTED_FORMATS:
        fmt_list = ", ".join(sorted(SUPPORTED_FORMATS.keys()))
        raise ValueError(
            f"Unsupported format '{suffix}' for file: {path}\n"
            f"Supported formats: {fmt_list}\n"
            "To add PDF/Word support, install the optional packages noted in the "
            "CONFIGURATION section at the top of this script."
        )

    if suffix == ".json":
        with open(path, encoding="utf-8") as fh:
            return json.dumps(json.load(fh), indent=2, ensure_ascii=False)

    if suffix == ".jsonl":
        lines = []
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line:
                    lines.append(json.dumps(json.loads(line), ensure_ascii=False))
        return "\n".join(lines)

    # Generic text-based formats
    with open(path, encoding="utf-8") as fh:
        return fh.read()


# ---------------------------------------------------------------------------
#  Prompt construction
# ---------------------------------------------------------------------------

def _build_user_prompt(
    content: str,
    example_index: int,
    total_examples: int,
    output_structure: dict,
    json_schema: Optional[dict],
) -> str:
    """Return the user-turn prompt for generating one training example."""
    structure_str = json.dumps(output_structure, indent=2, ensure_ascii=False)
    schema_block = (
        f"\nThe JSON must also conform to this schema:\n"
        f"{json.dumps(json_schema, indent=2, ensure_ascii=False)}\n"
        if json_schema
        else ""
    )
    keys = list(output_structure.keys())
    key_descriptions = "\n".join(
        f'- "{k}": {"system / context message for the assistant" if "system" in k else "user question or prompt" if "user" in k else "accurate assistant response"}'
        for k in keys
    )

    return (
        f"Source text:\n"
        f"---\n{content}\n---\n\n"
        f"Generate training example {example_index} of {total_examples}.\n"
        f"Make this example cover a DIFFERENT aspect than the other examples.\n\n"
        f"Required JSON structure:\n{structure_str}\n"
        f"{schema_block}"
        f"Field meanings:\n{key_descriptions}\n\n"
        f"Output ONLY the JSON object — no markdown, no additional text:"
    )


# ---------------------------------------------------------------------------
#  Single example generation
# ---------------------------------------------------------------------------

def generate_single_example(
    model: str,
    api_base: str,
    content: str,
    example_index: int,
    total_examples: int,
    output_structure: dict,
    json_schema: Optional[dict],
    model_params: dict,
) -> dict:
    """Call the model and return a parsed training example dict.

    Args:
        model:            LiteLLM model identifier.
        api_base:         Base URL of the OpenAI-compatible endpoint.
        content:          Source file content.
        example_index:    1-based index of this example.
        total_examples:   Total number of examples requested.
        output_structure: Template dict defining the expected JSON keys.
        json_schema:      Optional JSON schema for structured-output mode.
        model_params:     Extra model parameters (temperature, max_tokens …).

    Returns:
        A dict representing the parsed training example.

    Raises:
        Exception: Propagates any LiteLLM / JSON parsing error to the caller.
    """
    import litellm  # imported here so the module loads even without litellm

    user_prompt = _build_user_prompt(
        content, example_index, total_examples, output_structure, json_schema
    )

    messages = [
        {"role": "system", "content": GENERATION_SYSTEM_PROMPT},
        {"role": "user",   "content": user_prompt},
    ]

    # Build response_format
    if json_schema:
        response_format = {
            "type": "json_schema",
            "json_schema": {
                "name":   "training_example",
                "schema": json_schema,
                "strict": True,
            },
        }
    else:
        response_format = {"type": "json_object"}

    completion_kwargs: dict = {
        "model":           model,
        "messages":        messages,
        "api_base":        api_base,
        "response_format": response_format,
        **model_params,
    }

    response = litellm.completion(**completion_kwargs)
    raw_text: str = response.choices[0].message.content.strip()

    # Strip accidental markdown code fences
    if raw_text.startswith("```"):
        raw_lines = raw_text.splitlines()
        start = 1
        end = len(raw_lines) - 1 if raw_lines[-1].strip() == "```" else len(raw_lines)
        raw_text = "\n".join(raw_lines[start:end]).strip()

    return json.loads(raw_text)


# ---------------------------------------------------------------------------
#  Per-file orchestration
# ---------------------------------------------------------------------------

def process_file(
    file_path: str,
    model: str,
    api_base: str,
    num_examples: int,
    output_structure: dict,
    json_schema: Optional[dict],
    model_params: dict,
    parallel: bool,
    workers: int,
    failed_examples: list,
) -> list[dict]:
    """Generate *num_examples* training examples from *file_path*.

    Errors on individual examples are logged and appended to *failed_examples*;
    the remaining examples continue to be generated.

    Args:
        file_path:        Path to the source file.
        model:            LiteLLM model identifier.
        api_base:         API base URL.
        num_examples:     How many examples to produce.
        output_structure: Expected JSON shape.
        json_schema:      Optional strict schema.
        model_params:     Model generation parameters.
        parallel:         Whether to use a thread pool.
        workers:          Thread-pool size (only when *parallel* is True).
        failed_examples:  Shared list; failed entries are appended here.

    Returns:
        List of successfully generated example dicts.
    """
    logger.info(f"Reading: {file_path}")
    content = read_source_file(file_path)
    logger.info(f"  {len(content):,} characters loaded. Generating {num_examples} example(s)…")

    results: list[dict] = []

    def _generate_one(index: int) -> Optional[dict]:
        try:
            logger.debug(f"    [{Path(file_path).name}] example {index}/{num_examples} …")
            example = generate_single_example(
                model=model,
                api_base=api_base,
                content=content,
                example_index=index,
                total_examples=num_examples,
                output_structure=output_structure,
                json_schema=json_schema,
                model_params=model_params,
            )
            logger.info(f"  ✓ [{Path(file_path).name}] example {index}/{num_examples}")
            return example
        except Exception as exc:
            logger.error(
                f"  ✗ [{Path(file_path).name}] example {index}/{num_examples} failed: {exc}"
            )
            failed_examples.append(
                {
                    "file":          str(file_path),
                    "example_index": index,
                    "error":         str(exc),
                    "timestamp":     datetime.now(timezone.utc).isoformat(),
                }
            )
            return None

    if parallel and num_examples > 1:
        effective_workers = min(workers, num_examples)
        logger.info(f"  Parallel mode: {effective_workers} workers")
        with concurrent.futures.ThreadPoolExecutor(max_workers=effective_workers) as pool:
            futures = {pool.submit(_generate_one, i + 1): i + 1 for i in range(num_examples)}
            for future in concurrent.futures.as_completed(futures):
                result = future.result()
                if result is not None:
                    results.append(result)
    else:
        for i in range(num_examples):
            result = _generate_one(i + 1)
            if result is not None:
                results.append(result)

    return results


# ---------------------------------------------------------------------------
#  JSONL I/O helpers
# ---------------------------------------------------------------------------

def save_jsonl(records: list[dict], path: str) -> None:
    """Write *records* to *path* as a JSONL file (one JSON object per line)."""
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        for record in records:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
    logger.info(f"Saved {len(records)} example(s) → {out}")


def save_failed_jsonl(failed: list[dict], path: str) -> None:
    """Write *failed* entries to *path* as JSONL; skips if the list is empty."""
    if not failed:
        return
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        for item in failed:
            fh.write(json.dumps(item, ensure_ascii=False) + "\n")
    logger.warning(f"Saved {len(failed)} failed entry/entries → {out}")


# ---------------------------------------------------------------------------
#  CLI
# ---------------------------------------------------------------------------

def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="generate_train_sets_from_files",
        description=(
            "Generate LLM fine-tuning training datasets from text-based files.\n"
            "Outputs a JSONL file where each line is one training example."
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python generate_train_sets_from_files.py --files memories.md\n"
            "  python generate_train_sets_from_files.py --files a.txt b.md "
            "--output out.jsonl --num-examples 20\n"
            "  python generate_train_sets_from_files.py --files data.md "
            "--parallel --workers 8\n"
            "  python generate_train_sets_from_files.py --files data.md "
            "--schema schema.json --failed-file failed.jsonl\n"
        ),
    )

    # Input / output
    parser.add_argument(
        "--files", "-f",
        nargs="+",
        default=DEFAULT_INPUT_FILES,
        metavar="FILE",
        help="One or more input files (supported: " + ", ".join(sorted(SUPPORTED_FORMATS)) + ").",
    )
    parser.add_argument(
        "--output", "-o",
        default=DEFAULT_OUTPUT_FILE,
        metavar="FILE",
        help=f"Output JSONL file path. Default: {DEFAULT_OUTPUT_FILE}",
    )
    parser.add_argument(
        "--num-examples", "-n",
        type=int,
        default=DEFAULT_NUM_EXAMPLES,
        metavar="N",
        help=f"Training examples to generate per input file. Default: {DEFAULT_NUM_EXAMPLES}",
    )

    # Model / API
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        metavar="URL",
        help=f"OpenAI-compatible API base URL. Default: {DEFAULT_BASE_URL}",
    )
    parser.add_argument(
        "--model", "-m",
        default=DEFAULT_MODEL,
        metavar="NAME",
        help=f"LiteLLM model identifier. Default: {DEFAULT_MODEL}",
    )

    # Model parameters
    parser.add_argument(
        "--temperature",
        type=float,
        default=MODEL_PARAMS["temperature"],
        metavar="FLOAT",
        help=f"Sampling temperature. Default: {MODEL_PARAMS['temperature']}",
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=MODEL_PARAMS["max_tokens"],
        metavar="INT",
        help=f"Maximum tokens in the response. Default: {MODEL_PARAMS['max_tokens']}",
    )
    parser.add_argument(
        "--top-p",
        type=float,
        default=MODEL_PARAMS["top_p"],
        metavar="FLOAT",
        help=f"Nucleus sampling top-p. Default: {MODEL_PARAMS['top_p']}",
    )

    # Schema
    parser.add_argument(
        "--schema",
        default=None,
        metavar="FILE",
        help="Path to a JSON Schema file for structured output. "
             "Overrides DEFAULT_JSON_SCHEMA in the configuration section.",
    )

    # Parallelism
    parser.add_argument(
        "--parallel",
        action="store_true",
        default=PARALLEL_GENERATION,
        help="Enable parallel generation using a thread pool.",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=PARALLEL_WORKERS,
        metavar="N",
        help=f"Thread-pool size (used only with --parallel). Default: {PARALLEL_WORKERS}",
    )

    # Failure handling
    parser.add_argument(
        "--failed-file",
        default=DEFAULT_FAILED_FILE if SAVE_FAILED_EXAMPLES else None,
        metavar="FILE",
        help=(
            "JSONL file to save failed example metadata for later review. "
            f"Default: {DEFAULT_FAILED_FILE if SAVE_FAILED_EXAMPLES else 'not saved'}"
        ),
    )

    # Verbosity
    parser.add_argument(
        "--verbose", "-v",
        action="store_true",
        help="Enable DEBUG-level logging.",
    )

    return parser


# ---------------------------------------------------------------------------
#  Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    """Main entry point — parses arguments and orchestrates generation."""
    parser = _build_arg_parser()
    args = parser.parse_args()

    # Logging verbosity
    if args.verbose:
        logger.setLevel(logging.DEBUG)
        logging.getLogger("litellm").setLevel(logging.DEBUG)
    else:
        logging.getLogger("litellm").setLevel(logging.WARNING)
        logging.getLogger("httpx").setLevel(logging.WARNING)
        logging.getLogger("httpcore").setLevel(logging.WARNING)

    # Check LiteLLM is available
    try:
        import litellm  # noqa: F401
    except ImportError:
        logger.error(
            "LiteLLM is not installed. Run:  pip install litellm"
        )
        sys.exit(1)

    # Load JSON schema
    json_schema: Optional[dict] = deepcopy(DEFAULT_JSON_SCHEMA)
    if args.schema:
        schema_path = Path(args.schema)
        if not schema_path.exists():
            logger.error(f"Schema file not found: {args.schema}")
            sys.exit(1)
        with open(schema_path, encoding="utf-8") as fh:
            json_schema = json.load(fh)
        logger.info(f"Loaded JSON schema from {schema_path}")

    # Merge model parameters
    model_params = {
        **MODEL_PARAMS,
        "temperature": args.temperature,
        "max_tokens":  args.max_tokens,
        "top_p":       args.top_p,
    }

    output_structure = deepcopy(OUTPUT_STRUCTURE)

    # Banner
    sep = "=" * 62
    logger.info(sep)
    logger.info("  Training Data Generator — ACS / Jarvis")
    logger.info(sep)
    logger.info(f"  Model      : {args.model}")
    logger.info(f"  Base URL   : {args.base_url}")
    logger.info(f"  Input files: {', '.join(args.files)}")
    logger.info(f"  Output     : {args.output}")
    logger.info(f"  Examples   : {args.num_examples} per file")
    logger.info(f"  Parallel   : {'yes (' + str(args.workers) + ' workers)' if args.parallel else 'no'}")
    logger.info(f"  Schema     : {args.schema or 'none (default structure)'}")
    logger.info(sep)

    all_examples: list[dict] = []
    all_failed:   list[dict] = []

    for file_path in args.files:
        try:
            examples = process_file(
                file_path=file_path,
                model=args.model,
                api_base=args.base_url,
                num_examples=args.num_examples,
                output_structure=output_structure,
                json_schema=json_schema,
                model_params=model_params,
                parallel=args.parallel,
                workers=args.workers,
                failed_examples=all_failed,
            )
            all_examples.extend(examples)
            logger.info(
                f"  {len(examples)}/{args.num_examples} example(s) generated from {file_path}"
            )
        except FileNotFoundError as exc:
            logger.error(str(exc))
        except ValueError as exc:
            logger.error(str(exc))
        except Exception as exc:
            logger.error(f"Unexpected error processing '{file_path}': {exc}")

    # Persist results
    if all_examples:
        save_jsonl(all_examples, args.output)
    else:
        logger.warning("No examples were generated. Check the errors logged above.")

    if all_failed and args.failed_file:
        save_failed_jsonl(all_failed, args.failed_file)

    logger.info(sep)
    logger.info(
        f"  Done — {len(all_examples)} generated, {len(all_failed)} failed."
    )
    logger.info(sep)


if __name__ == "__main__":
    main()
