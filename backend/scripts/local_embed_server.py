"""Local OpenAI-compatible semantic embedding server using cached sentence-transformers/all-MiniLM-L6-v2."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from transformers import AutoModel, AutoTokenizer


def resolve_snapshot_dir() -> str:
    explicit = os.getenv("LOCAL_EMBED_MODEL_PATH", "").strip()
    if explicit:
        return explicit
    default_hub = Path.home() / ".cache" / "huggingface" / "hub" / "models--sentence-transformers--all-MiniLM-L6-v2" / "snapshots"
    if default_hub.exists():
        snapshots = sorted([p for p in default_hub.iterdir() if p.is_dir()])
        if snapshots:
            return str(snapshots[-1])
    return "sentence-transformers/all-MiniLM-L6-v2"


MODEL_PATH = resolve_snapshot_dir()
TOKENIZER = AutoTokenizer.from_pretrained(MODEL_PATH, local_files_only=True)
MODEL = AutoModel.from_pretrained(MODEL_PATH, local_files_only=True)
MODEL.eval()


def mean_pool(last_hidden_state: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
    mask_expanded = attention_mask.unsqueeze(-1).expand(last_hidden_state.size()).float()
    sum_embeddings = torch.sum(last_hidden_state * mask_expanded, dim=1)
    sum_mask = torch.clamp(mask_expanded.sum(dim=1), min=1e-9)
    return torch.nn.functional.normalize(sum_embeddings / sum_mask, p=2, dim=1)


def embed_texts(texts: list[str]) -> list[list[float]]:
    encoded = TOKENIZER(texts, padding=True, truncation=True, max_length=512, return_tensors="pt")
    with torch.no_grad():
        outputs = MODEL(**encoded)
        pooled = mean_pool(outputs.last_hidden_state, encoded["attention_mask"])
    return [[float(x) for x in row] for row in pooled.cpu().tolist()]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return

    def _send_json(self, code: int, payload: object) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health" or self.path == "/v1/health":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "model": "sentence-transformers/all-MiniLM-L6-v2",
                    "dimensions": int(MODEL.config.hidden_size),
                },
            )
            return
        self._send_json(404, {"error": "not_found"})

    def do_POST(self) -> None:
        if self.path != "/v1/embeddings":
            self._send_json(404, {"error": "not_found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 2_000_000))
            data = json.loads(raw.decode("utf-8"))
            inp = data.get("input", [])
            texts = [inp] if isinstance(inp, str) else list(inp)
            if not texts or len(texts) > 128 or not all(isinstance(t, str) for t in texts):
                self._send_json(400, {"error": "invalid_input"})
                return
            vectors = embed_texts(texts)
            self._send_json(
                200,
                {
                    "object": "list",
                    "model": "sentence-transformers/all-MiniLM-L6-v2",
                    "data": [
                        {"object": "embedding", "index": idx, "embedding": vec}
                        for idx, vec in enumerate(vectors)
                    ],
                },
            )
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})


def main() -> int:
    port = int(os.getenv("LOCAL_EMBED_PORT", "8001"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"RentWise local MiniLM embeddings listening on 127.0.0.1:{port} (dim={MODEL.config.hidden_size})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
