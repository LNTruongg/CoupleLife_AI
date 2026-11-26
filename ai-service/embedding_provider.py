"""Lớp trừu tượng Model-Agnostic cho embedding service.

Cho phép thay thế hoặc nâng cấp embedding model trong tương lai mà không ảnh hưởng
đến logic nghiệp vụ của Spring Boot Backend hoặc React Frontend.
Hỗ trợ kiểm tra tương thích giữa model và vector index hiện hành (manifest.json).
"""
import os
import json
import logging
import threading
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

import config as cfg

logger = logging.getLogger("ai_service.embedding_provider")


class IncompatibleIndexError(Exception):
    """Ngoại lệ ném ra khi vector index không tương thích với embedding model hiện tại."""
    pass


class BaseEmbeddingProvider(ABC):
    """Giao diện trừu tượng cho mọi Embedding Provider."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Tên định danh của mô hình."""
        pass

    @property
    @abstractmethod
    def dimension(self) -> int:
        """Kích thước vector embedding (dim)."""
        pass

    @abstractmethod
    def embed_query(self, query: str) -> np.ndarray:
        """Tạo vector embedding cho câu truy vấn (1D numpy array, float32)."""
        pass

    @abstractmethod
    def embed_docs(self, texts: List[str]) -> np.ndarray:
        """Tạo vector embedding cho danh sách tài liệu (2D numpy array, float32)."""
        pass

    def validate_index_compatibility(self, index_dir: Optional[Path] = None) -> bool:
        """Kiểm tra tính tương thích giữa model hiện tại và manifest của vector index."""
        from vector_store import VectorStore
        idx_dir = Path(index_dir or cfg.INDEX_DIR)
        vs = VectorStore(idx_dir)
        cur_dir = vs.current_dir()
        if cur_dir is None:
            cur_dir = idx_dir if (idx_dir / "manifest.json").exists() else None

        if cur_dir is None:
            return True

        manifest_file = cur_dir / "manifest.json"
        if not manifest_file.exists():
            return True

        try:
            with open(manifest_file, "r", encoding="utf-8") as f:
                manifest = json.load(f)

            index_dim = manifest.get("dim")
            index_model = manifest.get("model")

            # 1. Kiểm tra số chiều vector
            if index_dim is not None and index_dim != self.dimension:
                raise IncompatibleIndexError(
                    f"Vector index dimension ({index_dim}) không khớp với "
                    f"model dimension ({self.dimension}) của '{self.model_name}'"
                )

            # 2. Kiểm tra định danh model (chống trường hợp cùng số chiều nhưng khác model vector space)
            if index_model and self.model_name:
                def _norm(name: str) -> str:
                    n = name.strip().lower()
                    if n.startswith("@cf/"):
                        n = n[4:]
                    return n

                if _norm(index_model) != _norm(self.model_name):
                    raise IncompatibleIndexError(
                        f"Vector index được xây dựng bởi mô hình '{index_model}', không tương thích với "
                        f"mô hình hiện tại '{self.model_name}'. Dù có thể cùng số chiều ({self.dimension}), "
                        f"không gian biểu diễn vector của hai mô hình khác nhau không thể so khớp ngữ nghĩa."
                    )

            return True
        except Exception as e:
            if isinstance(e, IncompatibleIndexError):
                raise
            return True


class SentenceTransformerProvider(BaseEmbeddingProvider):
    """Embedding Provider sử dụng HuggingFace SentenceTransformers (mặc định: BAAI/bge-m3)."""

    def __init__(self, model_name: Optional[str] = None, device: Optional[str] = None, dim: Optional[int] = None):
        self._model_name = model_name or os.environ.get("EMBED_MODEL", cfg.EMBED_MODEL)
        self._device_setting = device or os.environ.get("EMBED_DEVICE", cfg.EMBED_DEVICE)
        self._dim = dim or int(os.environ.get("EMBED_DIM", "1024"))
        self._model = None

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimension(self) -> int:
        return self._dim

    def _load_model(self):
        if self._model is None:
            import torch
            from sentence_transformers import SentenceTransformer

            device = self._device_setting
            if device == "auto":
                device = "cuda" if torch.cuda.is_available() else "cpu"

            if device == "cuda":
                self._model = SentenceTransformer(
                    self._model_name,
                    device="cuda",
                    model_kwargs={"torch_dtype": torch.float16}
                )
            else:
                self._model = SentenceTransformer(
                    self._model_name,
                    device="cpu",
                    model_kwargs={"torch_dtype": torch.bfloat16}
                )
            self._model.max_seq_length = cfg.EMBED_MAX_SEQ

            # Cập nhật dimension thực tế từ model nếu có
            if hasattr(self._model, "get_embedding_dimension"):
                actual_dim = self._model.get_embedding_dimension()
                if actual_dim:
                    self._dim = actual_dim
            elif hasattr(self._model, "get_sentence_embedding_dimension"):
                actual_dim = self._model.get_sentence_embedding_dimension()
                if actual_dim:
                    self._dim = actual_dim
        return self._model

    def embed_query(self, query: str) -> np.ndarray:
        model = self._load_model()
        prefix = getattr(cfg, "EMBED_QUERY_PREFIX", "")
        v = model.encode([prefix + query], normalize_embeddings=True, convert_to_tensor=True)[0]
        return v.float().cpu().numpy()

    def embed_docs(self, texts: List[str]) -> np.ndarray:
        model = self._load_model()
        prefix = getattr(cfg, "EMBED_DOC_PREFIX", "")
        formatted = [prefix + t for t in texts]
        return model.encode(
            formatted,
            batch_size=cfg.EMBED_BATCH,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True
        )


class BoundedTTLCache:
    """Thread-safe bounded in-memory cache with TTL for embedding vectors."""

    def __init__(self, maxsize: int = 1000, ttl_seconds: float = 3600.0):
        self.maxsize = maxsize
        self.ttl = ttl_seconds
        self._cache: Dict[str, Tuple[float, np.ndarray]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[np.ndarray]:
        with self._lock:
            if key in self._cache:
                ts, val = self._cache[key]
                if time.time() - ts < self.ttl:
                    return val
                del self._cache[key]
            return None

    def set(self, key: str, val: np.ndarray):
        with self._lock:
            if len(self._cache) >= self.maxsize:
                # Evict oldest 20%
                items = sorted(self._cache.items(), key=lambda x: x[1][0])
                for k, _ in items[: max(1, len(items) // 5)]:
                    self._cache.pop(k, None)
            self._cache[key] = (time.time(), val)

    def clear(self):
        with self._lock:
            self._cache.clear()


class CloudflareEmbeddingProvider(BaseEmbeddingProvider):
    """Embedding Provider sử dụng Cloudflare Workers AI (@cf/baai/bge-m3).

    Đặc tính:
    - Serverless GPU trên Cloudflare, 0 MB model weights trên RAM local.
    - Chuẩn hóa L2 Unit Vector 1024 chiều, tương thích 100% với emb.npy hiện hữu.
    - Bounded in-memory TTL cache (tối đa 1000 truy vấn, TTL 1 giờ).
    - Timeout cấu hình mặc định 5.0s qua httpx.
    - An toàn: TUYỆT ĐỐI KHÔNG tự động fallback về model local khi lỗi.
    """

    def __init__(
        self,
        account_id: Optional[str] = None,
        api_token: Optional[str] = None,
        model_name: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
    ):
        self._account_id = (account_id or getattr(cfg, "CLOUDFLARE_ACCOUNT_ID", "")).strip()
        self._api_token = (api_token or getattr(cfg, "CLOUDFLARE_API_TOKEN", "")).strip()
        self._model_name = (model_name or getattr(cfg, "CLOUDFLARE_BGE_MODEL", "@cf/baai/bge-m3")).strip()
        self._timeout_seconds = timeout_seconds or getattr(cfg, "CLOUDFLARE_TIMEOUT_SECONDS", 5.0)
        self._dim = 1024
        self._cache = BoundedTTLCache(maxsize=1000, ttl_seconds=3600.0)

        if not self._account_id or not self._api_token:
            logger.warning("Cloudflare credentials chưa được cấu hình đầy đủ trong .env!")

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimension(self) -> int:
        return self._dim

    @property
    def endpoint_url(self) -> str:
        return f"https://api.cloudflare.com/client/v4/accounts/{self._account_id}/ai/run/{self._model_name}"

    def embed_query(self, query: str) -> np.ndarray:
        clean_q = query.strip()
        if not clean_q:
            return np.zeros(self._dim, dtype=np.float32)

        # 1. Kiểm tra cache
        cached = self._cache.get(clean_q)
        if cached is not None:
            return cached

        # 2. Gọi Cloudflare Workers AI
        import httpx

        headers = {
            "Authorization": f"Bearer {self._api_token}",
            "Content-Type": "application/json",
        }
        payload = {"text": [clean_q]}

        try:
            with httpx.Client(timeout=self._timeout_seconds) as client:
                resp = client.post(self.endpoint_url, headers=headers, json=payload)

            if resp.status_code == 200:
                data = resp.json()
                raw_vec = data.get("result", {}).get("data", [])
                if not raw_vec or len(raw_vec) == 0:
                    raise RuntimeError("Cloudflare Workers AI trả về danh sách vector rỗng.")
                vec = np.array(raw_vec[0], dtype=np.float32)
                if vec.shape[0] != self._dim:
                    raise RuntimeError(f"Cloudflare dimension {vec.shape[0]} khác {self._dim}")

                # Chuẩn hóa L2 Unit Vector
                norm = np.linalg.norm(vec)
                norm_vec = vec / norm if norm > 0 else vec
                self._cache.set(clean_q, norm_vec)
                return norm_vec
            elif resp.status_code == 429:
                logger.warning("Cloudflare Workers AI chạm giới hạn Free Tier (Rate Limited 429).")
                raise RuntimeError("Cloudflare Workers AI rate limited (429).")
            else:
                logger.warning(f"Cloudflare Workers AI lỗi HTTP {resp.status_code}.")
                raise RuntimeError(f"Cloudflare Workers AI error HTTP {resp.status_code}.")

        except Exception as e:
            logger.error("Lỗi khi gọi Cloudflare Workers AI embedding (%s).", type(e).__name__)
            # TUYỆT ĐỐI KHÔNG tự động fallback về model local
            raise

    def embed_docs(self, texts: List[str]) -> np.ndarray:
        import httpx

        headers = {
            "Authorization": f"Bearer {self._api_token}",
            "Content-Type": "application/json",
        }
        res = []
        batch_size = 32
        with httpx.Client(timeout=self._timeout_seconds * 2) as client:
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                resp = client.post(self.endpoint_url, headers=headers, json={"text": batch})
                resp.raise_for_status()
                data = resp.json().get("result", {}).get("data", [])
                for item in data:
                    vec = np.array(item, dtype=np.float32)
                    norm = np.linalg.norm(vec)
                    res.append(vec / norm if norm > 0 else vec)
        return np.vstack(res)


class MockEmbeddingProvider(BaseEmbeddingProvider):
    """Mock Provider phục vụ unit testing nhanh không cần nạp trọng số ~2GB."""

    def __init__(self, model_name: str = "mock-embedding-v1", dimension: int = 1024):
        self._model_name = model_name
        self._dim = dimension

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def dimension(self) -> int:
        return self._dim

    def embed_query(self, query: str) -> np.ndarray:
        np.random.seed(abs(hash(query)) % (2**32))
        vec = np.random.randn(self._dim).astype(np.float32)
        return vec / np.linalg.norm(vec)

    def embed_docs(self, texts: List[str]) -> np.ndarray:
        res = []
        for t in texts:
            np.random.seed(abs(hash(t)) % (2**32))
            vec = np.random.randn(self._dim).astype(np.float32)
            res.append(vec / np.linalg.norm(vec))
        return np.vstack(res)


_current_provider: Optional[BaseEmbeddingProvider] = None


def get_embedding_provider() -> BaseEmbeddingProvider:
    """Singleton getter trả về Embedding Provider hiện hành."""
    global _current_provider
    if _current_provider is None:
        provider_type = getattr(cfg, "EMBED_PROVIDER", "sentence_transformers").strip().lower()
        if provider_type in ("cloudflare", "cf", "workers_ai"):
            _current_provider = CloudflareEmbeddingProvider()
        elif provider_type == "mock":
            _current_provider = MockEmbeddingProvider()
        else:
            _current_provider = SentenceTransformerProvider()
    return _current_provider


def set_embedding_provider(provider: BaseEmbeddingProvider):
    """Cho phép ghi đè provider (phục vụ testing hoặc đổi model động)."""
    global _current_provider
    _current_provider = provider
