"""
Image OCR Processor (JPG, JPEG, PNG, Multipage TIFF)
Implements file validation, orientation correction, contrast normalization,
noise reduction, multipage TIFF frame iteration, and OCR extraction.
"""

from io import BytesIO
from typing import Dict, Any, List

from PIL import Image, ImageEnhance, ImageFilter, ImageOps, UnidentifiedImageError
import pytesseract


SUPPORTED_IMAGE_FORMATS = {"JPG", "JPEG", "PNG", "TIFF"}


def process_image_bytes(
    image_bytes: bytes,
    filename: str = "invoice_scan.jpg",
) -> Dict[str, Any]:
    ext = filename.rsplit(".", 1)[-1].upper() if "." in filename else "JPG"
    if ext not in SUPPORTED_IMAGE_FORMATS:
        raise ValueError(f"Unsupported image format: {ext}")
    if len(image_bytes) == 0:
        raise ValueError("Empty image file buffer")

    try:
        image = Image.open(BytesIO(image_bytes))
    except UnidentifiedImageError as exc:
        raise ValueError("Uploaded image is not a readable image file") from exc

    pages: List[Dict[str, Any]] = []
    try:
        frame_count = getattr(image, "n_frames", 1)
        for idx in range(frame_count):
            image.seek(idx)
            frame = ImageOps.exif_transpose(image.copy()).convert("L")
            frame = ImageEnhance.Contrast(frame).enhance(1.5)
            frame = frame.filter(ImageFilter.MedianFilter(size=3))
            text = pytesseract.image_to_string(frame).strip()
            pages.append(
                {
                    "page_number": idx + 1,
                    "extracted_text": text,
                    "extraction_method": "tesseract_ocr",
                    "preprocessing": {
                        "orientation_corrected": True,
                        "noise_reduced": True,
                        "contrast_enhanced": True,
                    },
                    "processing_status": "completed" if text else "failed",
                }
            )
    except pytesseract.TesseractNotFoundError as exc:
        raise RuntimeError(
            "Tesseract OCR is not installed or is not available on PATH"
        ) from exc
    finally:
        image.close()

    return {
        "filename": filename,
        "file_type": ext,
        "page_count": len(pages),
        "pages": pages,
    }
