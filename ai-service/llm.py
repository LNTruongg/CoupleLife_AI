"""Gọi LLM local qua Ollama, đầu ra JSON theo schema (structured output)."""
import json
import urllib.request

import config as cfg


def ollama_json(messages, schema, timeout=180, temperature=0.0, num_ctx=4096):
    """Gửi messages, ép đầu ra theo JSON schema, trả về dict (chưa kiểm tra nghiệp vụ)."""
    body = {"model": cfg.OLLAMA_MODEL, "messages": messages, "format": schema, "stream": False, "think": False,
            "options": {"temperature": temperature, "num_ctx": num_ctx}}
    req = urllib.request.Request(cfg.OLLAMA_URL, data=json.dumps(body).encode("utf-8"),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(json.loads(r.read())["message"]["content"])
