"""Focused tests for AI-service configuration and provider selection."""

import config as cfg
import embedding_provider


def test_embedding_provider_uses_loaded_configuration(monkeypatch):
    monkeypatch.setattr(cfg, "EMBED_PROVIDER", "mock")
    monkeypatch.setattr(embedding_provider, "_current_provider", None)

    provider = embedding_provider.get_embedding_provider()

    assert isinstance(provider, embedding_provider.MockEmbeddingProvider)

    monkeypatch.setattr(embedding_provider, "_current_provider", None)


def test_provider_configuration_is_normalized():
    assert cfg.AI_PROVIDER == cfg.AI_PROVIDER.strip().lower()
    assert cfg.GROQ_MODEL == cfg.GROQ_MODEL.strip()
    assert cfg.EMBED_PROVIDER == cfg.EMBED_PROVIDER.strip().lower()
