# Makes the wood's grain of the menu (src/menu.css, --mnG): noise drawn out sideways, that closes on itself on all four sides. Own work, nothing taken from elsewhere.
#   python3 tools/menu-grain.py     prints the picture as a data address
import numpy as np, io, base64
from PIL import Image
W, H = 256, 144; r = np.random.default_rng(9)
def noise(fx, fy, p):   # periodic noise: a spectrum that falls off quickly along the grain and slowly across it
    x = np.fft.fftfreq(W)[None] * W; y = np.fft.fftfreq(H)[:, None] * H; a = 1 / (1 + (x / fx) ** 2 + (y / fy) ** 2) ** p
    n = np.fft.ifft2(np.fft.fft2(r.normal(size=(H, W))) * a).real; return (n - n.mean()) / n.std()
n = 0.75 * noise(1.6, 26, 1.7) + 0.45 * noise(3, 70, 1.8) + 0.3 * noise(1, 5, 2)
a = np.clip(0.2 + n * 0.17, 0, 0.72); a = np.round(a * 255 / 6) * 6
im = np.zeros((H, W, 4), np.uint8); im[..., :3] = (18, 4, 2); im[..., 3] = a
b = io.BytesIO(); Image.fromarray(im).save(b, 'WEBP', quality=20, alpha_quality=28, method=6); print('data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode())
