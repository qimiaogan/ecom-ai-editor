"""像素级评测框架：对确定性 case 计算 alpha_iou / mae / psnr / size。"""
from app.eval.runner import evaluate_case, run_case, run_dataset

__all__ = ["evaluate_case", "run_case", "run_dataset"]
