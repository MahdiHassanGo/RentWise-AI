"""Reproducible Unsloth QLoRA fine-tuning script for NVIDIA CUDA GPUs (12-16 GB VRAM).
Run only on a compatible NVIDIA CUDA workstation; do NOT run on CPU/macOS without CUDA.
"""
import hashlib
import json
import sys
from pathlib import Path

import torch


def main() -> int:
    if not torch.cuda.is_available():
        print(
            json.dumps(
                {
                    "status": "NOT_RUN",
                    "reason": "NVIDIA CUDA GPU unavailable (torch.cuda.is_available() == False). Follow ml/README.md on a 12-16 GB VRAM CUDA machine.",
                    "torchVersion": torch.__version__,
                },
                indent=2,
            )
        )
        return 0

    try:
        from datasets import load_dataset
        from trl import SFTConfig, SFTTrainer
        from unsloth import FastLanguageModel
        from unsloth.chat_templates import get_chat_template, train_on_responses_only
    except ImportError as exc:
        print(f"Missing GPU training dependencies (unsloth/trl/datasets): {exc}", file=sys.stderr)
        return 1

    root = Path(__file__).resolve().parents[2]
    train_file = root / "ml" / "data" / "sft-aug-train.jsonl"
    val_file = root / "ml" / "data" / "sft-aug-validation.jsonl"
    if not train_file.exists():
        train_file = root / "data" / "sft-train.jsonl"
        val_file = root / "data" / "sft-validation.jsonl"

    model_name = "unsloth/Qwen3-4B-unsloth-bnb-4bit"
    max_seq_length = 2048

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=model_name,
        max_seq_length=max_seq_length,
        dtype=None,
        load_in_4bit=True,
    )
    tokenizer = get_chat_template(tokenizer, chat_template="qwen-3")

    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=42,
    )

    def format_prompts(examples: dict) -> dict:
        texts = [
            tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False)
            for msgs in examples["messages"]
        ]
        return {"text": texts}

    dataset = load_dataset("json", data_files={"train": str(train_file), "validation": str(val_file)})
    dataset = dataset.map(format_prompts, batched=True)

    output_dir = root / "ml" / "checkpoints" / "qwen3-4b-rentwise"
    export_dir = root / "ml" / "exports" / "qwen3-4b-rentwise-adapter"

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=dataset["train"],
        eval_dataset=dataset["validation"],
        dataset_text_field="text",
        max_seq_length=max_seq_length,
        args=SFTConfig(
            output_dir=str(output_dir),
            per_device_train_batch_size=2,
            gradient_accumulation_steps=8,
            warmup_ratio=0.05,
            num_train_epochs=2,
            learning_rate=2e-4,
            fp16=not torch.cuda.is_bf16_supported(),
            bf16=torch.cuda.is_bf16_supported(),
            logging_steps=10,
            eval_strategy="steps",
            eval_steps=50,
            save_strategy="steps",
            save_steps=50,
            load_best_model_at_end=True,
            weight_decay=0.01,
            lr_scheduler_type="cosine",
            seed=42,
        ),
    )

    trainer = train_on_responses_only(
        trainer,
        instruction_part="<|im_start|>user\n",
        response_part="<|im_start|>assistant\n",
    )

    train_result = trainer.train()
    eval_metrics = trainer.evaluate()

    export_dir.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(str(export_dir))
    tokenizer.save_pretrained(str(export_dir))

    adapter_file = export_dir / "adapter_model.safetensors"
    adapter_sha = hashlib.sha256(adapter_file.read_bytes()).hexdigest() if adapter_file.exists() else None
    manifest = {
        "baseModel": model_name,
        "trainFile": str(train_file.name),
        "valFile": str(val_file.name),
        "trainMetrics": train_result.metrics,
        "evalMetrics": eval_metrics,
        "adapterSha256": adapter_sha,
        "gpuName": torch.cuda.get_device_name(0),
    }
    (export_dir / "adapter-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
