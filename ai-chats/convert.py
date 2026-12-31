"""Convert the JSONL session logs beside this script to Markdown."""

import json
from pathlib import Path
import re


def messages(source):
    # The response items hold the messages. Event records can repeat them.
    with source.open(encoding="utf-8-sig") as log:
        for number, line in enumerate(log, start=1):
            record = json.loads(line)
            if record.get("type") != "response_item":
                continue
            item = record["payload"]
            role = item.get("role")
            if item.get("type") != "message" or role not in {"user", "assistant"}:
                continue
            parts = []
            for part in item["content"]:
                if part.get("type") not in {"input_text", "output_text"}:
                    raise ValueError(f"{source.name}:{number}: unsupported message content")
                parts.append(part["text"])
            yield role, parts


def fenced_text(text):
    # Use a fence longer than any run of backticks already in the message.
    longest = max((len(run) for run in re.findall(r"`+", text)), default=0)
    fence = "`" * max(3, longest + 1)
    separator = "" if text.endswith(("\n", "\r")) else "\n"
    return f"{fence}\n{text}{separator}{fence}\n\n"


def convert(source):
    entries = list(messages(source))
    destination = source.with_suffix(".md")
    with destination.open("w", encoding="utf-8", newline="") as output:
        for role, parts in entries:
            output.write(f"## {role.capitalize()}\n\n")
            for part in parts:
                output.write(fenced_text(part))
    return sum(role == "user" for role, _ in entries)


if __name__ == "__main__":
    folder = Path(__file__).resolve().parent
    for source in sorted(folder.glob("*.jsonl")):
        print(f"{source.name}: {convert(source)} user messages")
