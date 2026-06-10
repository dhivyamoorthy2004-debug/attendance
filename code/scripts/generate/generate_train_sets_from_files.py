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

    # Parallel generation (8 workers, 5 passes)
    python generate_train_sets_from_files.py --files data.md \\
        --num-examples 10 --passes 5 --parallel --workers 4

    # Custom JSON schema for output structure
    python generate_train_sets_from_files.py --files data.md --schema schema.json

    # Verbose debug output and save failed examples
    python generate_train_sets_from_files.py --files data.md \\
        --failed-file failed.jsonl --verbose
"""

import os
import sys
import time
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
DEFAULT_OUTPUT_FILE: str = "./data/output/training_data.jsonl"

# --- Generation strategy -------------------------------------------------
# Each pass sends the full source text ONCE and requests a batch of examples
# in a single LLM call.  MIN_EXAMPLES_PER_PASS is a lower bound — the LLM
# is instructed to exceed it whenever needed to cover every fact in the source.
MIN_EXAMPLES_PER_PASS: int = 50   # min examples the LLM must produce per pass
NUM_PASSES:            int = 5   # independent passes per source file
#                                  Total minimum ≈ MIN_EXAMPLES_PER_PASS × NUM_PASSES

# --- Additional run-specific prompt --------------------------------------
# Appended verbatim to every LLM call.  Leave as "" for no extra instructions.
ADDITIONAL_PROMPT: str = f"""
The user specified in the output JSON is who interacts with the assistant. The user will ask questions or give instructions to the assistant, and the assistant will respond based on the source text.
The assistant is who is going to be fine-tuned and should learn to respond to the user based on the source text.
So in the user section I means the user and in the assistant section I means the assistant.
User is different from assistant and they should not be confused with each other.
So construct the examples with this in mind.

**Note: You should generate at least {MIN_EXAMPLES_PER_PASS} examples.**
"""

# --- Parallel generation -------------------------------------------------
# Parallelism runs multiple PASSES simultaneously (not individual examples).
PARALLEL_GENERATION: bool = True   # Set True to enable by default
PARALLEL_WORKERS:    int  = 3      # Max concurrent passes

# --- Output JSON structure -----------------------------------------------
# Keys used in every generated training example.
# You can rename keys or add new ones here; the model will be instructed
# to produce exactly this shape.
OUTPUT_STRUCTURE: list = [
    {
        # "system": "",   # system / context message for Jarvis
        "user":   "",   # user turn (question / prompt)
        "assistant":  "",   # assistant response
    }
]

# --- Per-item JSON Schema for post-parse validation ---------------------
# Each parsed example dict is validated against this schema.
# Set to None to skip validation.
DEFAULT_JSON_SCHEMA: Optional[dict] = {
    "type": "array",
    "items": {
        "type": "object",
        "additionalProperties": False,
        "required": ["user", "assistant"],
        "properties": {
            # "instruction": {"type": "string"},
            "user":       {"type": "string"},
            "assistant":  {"type": "string"},
        },
    }
}
# DEFAULT_JSON_SCHEMA = None  # uncomment to disable per-item validation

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
    "reasoning_effort": "high",
    "allowed_openai_params": ['reasoning_effort'],
    # "extra_body": {"reasoning_effort": "on"},
    # "thinking": {"type": "enabled", "budget_tokens": 1024},
    # "drop_params": True,  # Drop unsupported params instead of erroring (for compatibility across models)
    # "allowed_openai_params": ['reasoning_effort'],
    # "frequency_penalty": 0.0,
    # "presence_penalty":  0.0,
}

# --- Failed example handling ---------------------------------------------
SAVE_FAILED_EXAMPLES: bool = True
DEFAULT_FAILED_FILE:  str  = "failed_examples.jsonl"

# --- Logging -------------------------------------------------------------
LOG_LEVEL:  int = logging.INFO
LOG_FORMAT: str = "%(asctime)s [%(levelname)s] %(message)s"

# --- System prompt -------------------------------------------------------
# Sent with every LLM call.  Establishes the generation task AND defines the
# critical persona rules that prevent pronoun / role confusion in outputs.

# The structure of the output should be like:
# {json.dumps(OUTPUT_STRUCTURE, indent=2, ensure_ascii=False)}

# Generate examples that are accurate, non-redundant, and cover all factual statements in the source.
# Generate AT LEAST {MIN_EXAMPLES_PER_PASS} examples; if more are needed to cover all facts, generate as many as required.

GENERATION_SYSTEM_PROMPT: str = f"""\
You are an expert training-data generator for large language models.
You produce high-quality, diverse question-answer training pairs from a given source text.

══ OUTPUT FORMAT ══
Return a JSON object with a single key "examples" whose value is a JSON array.
Each element of the array must match the required JSON structure exactly.
Output ONLY valid JSON — no markdown fences, no prose, no comments.\
"""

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
    pass_index: int,
    total_passes: int,
    min_examples: int,
    output_structure: dict,
    json_schema: Optional[dict],
    additional_prompt: str,
) -> str:
    """Return the user-turn prompt for one generation pass (batch of examples)."""
    structure_str = json.dumps(output_structure, indent=2, ensure_ascii=False)
    schema_block = (
        f"Each object must also conform to this per-item schema:\n"
        f"{json.dumps(json_schema, indent=2, ensure_ascii=False)}\n\n"
        if json_schema
        else ""
    )
    # keys = list(output_structure.keys())
    # key_descriptions = "\n".join(
    #     f'  "{k}": '
    #     + (
    #         "system context / instruction for Jarvis"
    #         if "system" in k
    #         else (
    #             "Ashok's question or request — follow the persona pronoun rules exactly"
    #             if "user" in k
    #             else "Jarvis's accurate and helpful response (assistant turn)"
    #         )
    #     )
    #     for k in keys
    # )
    additional_block = (
        f"Additional instructions for this run:\n{additional_prompt.strip()}\n\n"
        if additional_prompt.strip()
        else ""
    )

    return (
        f"SOURCE TEXT:\n"
        f"{'─' * 60}\n{content}\n{'─' * 60}\n\n"
        # f"TASK — Pass {pass_index} of {total_passes}:\n"
        f"Generate AT LEAST {min_examples} diverse training examples from the source text above.\n"
        f"• You MUST cover ALL factual statements present in the source.\n"
        f"  If covering every fact requires more than {min_examples} examples, generate as many\n"
        f"  as needed — {min_examples} is a MINIMUM threshold, not a maximum.\n"
        f"• Each example must address a DIFFERENT fact or aspect of the source.\n"
        f"• Do NOT repeat facts or paraphrase examples produced in earlier passes.\n\n"
        f"{additional_block}"
        f"Required structure for each example object:\n{structure_str}\n"
        # f"Field meanings:\n{key_descriptions}\n\n"
        f"{schema_block}"
        f'Return a JSON object: {{"examples": [ ...array of example objects... ]}}\n'
        f"Output ONLY the JSON — no markdown, no commentary:"
    )


# ---------------------------------------------------------------------------
#  Single example generation
# ---------------------------------------------------------------------------

def generate_pass(
    model: str,
    api_base: str,
    content: str,
    pass_index: int,
    total_passes: int,
    min_examples: int,
    output_structure: dict,
    json_schema: Optional[dict],
    model_params: dict,
    additional_prompt: str,
) -> list[dict]:
    """Call the model once and return a batch of parsed training examples.

    Each call sends the full source content with a request for AT LEAST
    *min_examples* diverse examples.  The model may produce more if needed
    to cover all facts in the source.

    Args:
        model:             LiteLLM model identifier.
        api_base:          Base URL of the OpenAI-compatible endpoint.
        content:           Source file text.
        pass_index:        1-based index of this pass (for prompt context).
        total_passes:      Total number of passes planned.
        min_examples:      Minimum number of examples the model must produce.
        output_structure:  Template dict defining the expected JSON keys.
        json_schema:       Optional per-item schema for post-parse validation.
        model_params:      Extra model parameters (temperature, max_tokens …).
        additional_prompt: Extra instructions appended to the user prompt.

    Returns:
        List of valid example dicts; items missing required keys are skipped.

    Raises:
        Exception: Propagates LiteLLM / JSON parsing errors to the caller.
    """
    import litellm  # imported here so the module loads even without litellm

    user_prompt = _build_user_prompt(
        content=content,
        pass_index=pass_index,
        total_passes=total_passes,
        min_examples=min_examples,
        output_structure=output_structure,
        json_schema=json_schema,
        additional_prompt=additional_prompt,
    )

    print("\n" + "=" * 60)
    print(f"PASS {pass_index}/{total_passes} — USER PROMPT:\n")
    print(user_prompt)
    print("=" * 60 + "\n")

    messages = [
        {"role": "system", "content": GENERATION_SYSTEM_PROMPT},
        {"role": "user",   "content": user_prompt},
    ]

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
    
    try_again = True
    try_count = 0
    try_limit = 3

    while try_again and try_count < try_limit:
        try_count += 1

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

        parsed = json.loads(raw_text)

        # Unwrap {"examples": [...]} wrapper; handle edge cases gracefully
        if isinstance(parsed, dict):
            examples: list = parsed.get("examples", [parsed])
            if not isinstance(examples, list):
                examples = [examples]
        elif isinstance(parsed, list):
            examples = parsed
        else:
            raise ValueError(f"Unexpected response type: {type(parsed).__name__}")

        # Validate each item has the required output keys
        # required_keys = set(output_structure.keys())
        valid: list[dict] = []
        for i, ex in enumerate(examples, start=1):
            if not isinstance(ex, dict):
                logger.warning(f"    Item {i} is not a dict — skipping.")
                continue
            # missing = required_keys - set(ex.keys())
            # if missing:
            #     logger.warning(f"    Item {i} missing keys {missing} — skipping.")
            #     continue
            valid.append(ex)
        
        if not valid or len(valid) < 3:
            logger.warning(
                f"  Pass {pass_index}/{total_passes} produced {len(valid)} valid example(s), "
                f"which is below the minimum threshold of {min_examples}."
            )
            time.sleep(2)  # brief pause before retrying
        else:
            print(f"**************  Pass {pass_index}/{total_passes} produced {len(valid)} valid example(s).")
            try_again = False

    return valid


# ---------------------------------------------------------------------------
#  Per-file orchestration
# ---------------------------------------------------------------------------

def process_file(
    file_path: str,
    model: str,
    api_base: str,
    min_examples: int,
    num_passes: int,
    output_structure: dict,
    json_schema: Optional[dict],
    model_params: dict,
    parallel: bool,
    workers: int,
    failed_examples: list,
    additional_prompt: str,
) -> list[dict]:
    """Run *num_passes* generation passes over *file_path*.

    Each pass sends the full source text once and requests AT LEAST
    *min_examples* training examples in a single LLM call.  Passes can
    run in parallel to speed up large jobs.

    Errors on individual passes are caught, logged, and appended to
    *failed_examples*; the remaining passes continue unaffected.

    Args:
        file_path:        Path to the source file.
        model:            LiteLLM model identifier.
        api_base:         API base URL.
        min_examples:     Minimum examples the LLM must produce per pass.
        num_passes:       Number of independent generation passes to run.
        output_structure: Expected JSON shape for each example.
        json_schema:      Optional per-item schema for validation.
        model_params:     Model generation parameters.
        parallel:         Whether to run passes concurrently.
        workers:          Thread-pool size (only when *parallel* is True).
        failed_examples:  Shared list; failed pass metadata is appended here.
        additional_prompt: Extra instructions for every LLM call.

    Returns:
        Combined list of successfully generated example dicts from all passes.
    """
    logger.info(f"Reading: {file_path}")
    content = read_source_file(file_path)
    logger.info(
        f"  {len(content):,} characters. "
        f"{num_passes} pass(es) × ≥{min_examples} examples each …"
    )

    all_results: list[dict] = []
    fname = Path(file_path).name

    def _run_pass(pass_index: int) -> list[dict]:
        try:
            logger.info(f"  → Pass {pass_index}/{num_passes} [{fname}] …")
            examples = generate_pass(
                model=model,
                api_base=api_base,
                content=content,
                pass_index=pass_index,
                total_passes=num_passes,
                min_examples=min_examples,
                output_structure=output_structure,
                json_schema=json_schema,
                model_params=model_params,
                additional_prompt=additional_prompt,
            )
            logger.info(
                f"  ✓ Pass {pass_index}/{num_passes} [{fname}] "
                f"— {len(examples)} example(s)"
            )
            return examples
        except Exception as exc:
            logger.error(f"  ✗ Pass {pass_index}/{num_passes} [{fname}] failed: {exc}")
            failed_examples.append(
                {
                    "file":       str(file_path),
                    "pass_index": pass_index,
                    "error":      str(exc),
                    "timestamp":  datetime.now(timezone.utc).isoformat(),
                }
            )
            return []

    if parallel and num_passes > 1:
        effective_workers = min(workers, num_passes)
        logger.info(f"  Parallel mode: {effective_workers} workers across {num_passes} passes")
        with concurrent.futures.ThreadPoolExecutor(max_workers=effective_workers) as pool:
            futures = {pool.submit(_run_pass, i + 1): i + 1 for i in range(num_passes)}
            for future in concurrent.futures.as_completed(futures):
                all_results.extend(future.result())
    else:
        for i in range(num_passes):
            all_results.extend(_run_pass(i + 1))

    return all_results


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
            "--output out.jsonl --num-examples 10 --passes 3\n"
            "  python generate_train_sets_from_files.py --files data.md "
            "--parallel --workers 4 --passes 5\n"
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
        default=MIN_EXAMPLES_PER_PASS,
        metavar="N",
        help=(
            f"Minimum examples the LLM must produce per pass. "
            f"The LLM may generate more to cover all source facts. "
            f"Default: {MIN_EXAMPLES_PER_PASS}"
        ),
    )
    parser.add_argument(
        "--passes", "-p",
        type=int,
        default=NUM_PASSES,
        metavar="N",
        help=f"Number of independent generation passes per source file. Default: {NUM_PASSES}",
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
    logger.info(f"  Strategy   : {args.passes} pass(es) × ≥{args.num_examples} examples/pass")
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
                min_examples=args.num_examples,
                num_passes=args.passes,
                output_structure=output_structure,
                json_schema=json_schema,
                model_params=model_params,
                parallel=args.parallel,
                workers=args.workers,
                failed_examples=all_failed,
                additional_prompt=ADDITIONAL_PROMPT,
            )
            all_examples.extend(examples)
            logger.info(
                f"  {len(examples)} example(s) generated from {file_path}"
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
