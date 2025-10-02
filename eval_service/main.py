import os
from typing import List, Optional

from fastapi import FastAPI
from pydantic import BaseModel

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from sentence_transformers import SentenceTransformer
import sacrebleu

# Optional: TruLens + LangChain placeholders
try:
    from trulens_eval import Feedback
except Exception:
    Feedback = None

app = FastAPI()

_embedder = None


def get_embedder():
    global _embedder
    if _embedder is None:
        _embedder = SentenceTransformer("all-MiniLM-L6-v2")
    return _embedder


class Prompt(BaseModel):
    name: str
    template: str


class EvalRequest(BaseModel):
    inputs: List[str]
    prompts: List[Prompt]
    outputs: List[List[str]]  # shape [len(inputs)][len(prompts)]
    ground_truths: Optional[List[Optional[str]]] = None


class EvalResponse(BaseModel):
    metrics: List[List[dict]]


def bleu_score(hypothesis: str, reference: Optional[str]) -> Optional[float]:
    if reference is None or reference.strip() == "":
        return None
    try:
        return float(sacrebleu.corpus_bleu([hypothesis], [[reference]]).score)
    except Exception:
        return None


def cosine_to_truth(hypothesis: str, reference: Optional[str]) -> Optional[float]:
    if reference is None or reference.strip() == "":
        return None
    model = get_embedder()
    vecs = model.encode([hypothesis, reference])
    sim = cosine_similarity([vecs[0]], [vecs[1]])[0][0]
    return float(sim)


def pairwise_consistency(outputs_for_input: List[str]) -> float:
    model = get_embedder()
    if len(outputs_for_input) <= 1:
        return 1.0
    embeddings = model.encode(outputs_for_input)
    sims = cosine_similarity(embeddings)
    # average off-diagonal similarity
    n = len(outputs_for_input)
    total = 0.0
    count = 0
    for i in range(n):
        for j in range(n):
            if i == j:
                continue
            total += sims[i][j]
            count += 1
    return float(total / max(count, 1))


@app.post("/evaluate", response_model=EvalResponse)
def evaluate(req: EvalRequest):
    mtx: List[List[dict]] = []

    # Pre-compute per-input consistency across prompts
    for i, outs in enumerate(req.outputs):
        row: List[dict] = []
        input_consistency = pairwise_consistency(outs)
        gt = None
        if req.ground_truths is not None and i < len(req.ground_truths):
            gt = req.ground_truths[i]

        for j, out_text in enumerate(outs):
            metrics = {
                "response_length": len(out_text or ""),
                "pairwise_cosine_consistency": input_consistency
            }
            metrics["bleu_to_truth"] = bleu_score(out_text, gt)
            metrics["cosine_to_truth"] = cosine_to_truth(out_text, gt)
            row.append(metrics)
        mtx.append(row)

    return EvalResponse(metrics=mtx)


@app.get("/health")
def health():
    return {"ok": True}



