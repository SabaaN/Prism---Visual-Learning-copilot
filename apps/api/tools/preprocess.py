import io
from PIL import Image, ImageOps

MAX_SIDE = 1600

def preprocess(raw: bytes) -> bytes:
    img = Image.open(io.BytesIO(raw))
    img = ImageOps.exif_transpose(img)      # fix phone rotation
    img = img.convert("RGB")                # drops alpha and metadata
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=90)  # re-encoding removes EXIF
    return out.getvalue()