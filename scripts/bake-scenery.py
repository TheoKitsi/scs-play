"""Bake the legacy studio studies separately from the active coastal illustrations."""
from pathlib import Path
import math
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "img" / "studio-studies"
# Pigment, table colour, table height (world units).
MATERIALS = {
    "optics": ([.74, .16, .032], [.25, .071, .115], -1.23),
    "archive": ([.37, .25, .62], [.09, .088, .19], -.86),
    "calculus": ([.052, .48, .46], [.035, .13, .155], -1.05),
    "seed": ([.028, .32, .187], [.017, .055, .05], -1.05),
}


def normalize(v):
    return v / np.maximum(1e-7, np.linalg.norm(v, axis=-1, keepdims=True))


def turn(points, a, b, angle):
    rotated = points.copy()
    c, s = math.cos(angle), math.sin(angle)
    rotated[..., a] = points[..., a] * c - points[..., b] * s
    rotated[..., b] = points[..., a] * s + points[..., b] * c
    return rotated


def box_distance(p, size):
    v = np.abs(p) - size
    return np.linalg.norm(np.maximum(v, 0), axis=-1) + np.minimum(v.max(axis=-1), 0)


def distance(name, p):
    if name == "seed":
        bodies = []
        for center, radii, tilt in [([.31, -.13, 0], [.54, .99, .49], -.27),
                                     ([-.51, -.66, .19], [.48, .39, .45], .16),
                                     ([.94, -.77, .35], [.4, .28, .32], 0)]:
            local = turn(p-center, 0, 1, tilt) / radii
            bodies.append((np.linalg.norm(local, axis=-1)-1) * min(radii))
        return np.minimum.reduce(bodies)
    if name == "archive":
        slabs = [turn(p - [0, k*.52, 0], 0, 2, -.15+k*.28) for k in (-1, 0, 1)]
        return np.minimum.reduce([box_distance(slab, [.72, .16, .69])-.11 for slab in slabs])
    if name == "optics":
        q = turn(turn(p, 0, 1, .42), 1, 2, .3)
        return np.hypot(np.hypot(q[..., 0], q[..., 1])-.88, q[..., 2])-.29
    q = turn(turn(p, 0, 1, -.15), 0, 2, .54)
    holes = np.minimum.reduce([np.hypot(q[..., a], q[..., b]) for a, b in ((0, 1), (1, 2), (0, 2))])-.52
    return np.maximum(box_distance(q, .74)-.12, -holes)-.04


def trace(name, origin, ray, steps):
    t = np.full(len(ray), .001)
    live = np.ones(len(ray), bool)
    for _ in range(steps):
        if not live.any():
            break
        indices = np.flatnonzero(live)
        d = distance(name, origin[live] + ray[live]*t[live, None])
        t[live] += np.maximum(0, d)
        live[indices[(d < .0008) | (t[live] > 16)]] = False
    return t


def shade(name, p, ray, pigment):
    normal = normalize(np.stack([distance(name, p+axis*.001)-distance(name, p-axis*.001)
                                 for axis in np.eye(3)], axis=-1))
    reflection = ray-2*(ray*normal).sum(axis=-1)[:, None]*normal
    rx, ry = reflection[:, 0], reflection[:, 1]
    light = np.clip(normal @ normalize(np.array([-2, 4, 3])), 0, 1)
    fresnel = (1-np.clip((-ray*normal).sum(axis=-1), 0, 1))**4
    key = np.exp(-((rx+.43)/.14)**2) * np.clip(ry*4+.8, 0, 1)
    rim = np.exp(-((ry-.27)/.078)**2) * np.clip(rx*4, 0, 1)
    fill = np.exp(-((rx-.37)/.41)**2) * np.clip(ry*2, 0, 1)
    return (pigment*(.18+.62*light[:, None]+fill[:, None]*.83)
            + key[:, None]*[2, 1.68, 1.38] + rim[:, None]*[.7, 1.2, 1.9]
            + fresnel[:, None]*[.28, .31, .38])


def studio(name):
    pigment, ground, floor = MATERIALS[name]
    width, height = 512, 384
    yy, xx = np.indices((height, width), dtype=np.float32)
    camera = np.array([3.8, 2.45, 5.5])
    forward = normalize(np.array([0., .05, 0.])-camera)
    right = normalize(np.cross(forward, [0, 1, 0]))
    up = np.cross(right, forward)
    ray = normalize(forward + ((xx-width*.5)/height*.62)[..., None]*right
                    - ((yy-height*.5)/height*.62)[..., None]*up).reshape(-1, 3)
    origin = np.broadcast_to(camera, ray.shape)
    t = trace(name, origin, ray, 100)
    plane = (floor-camera[1])/np.minimum(ray[:, 1], -.0001)
    hit = t < np.minimum(plane, 15)
    surface = origin+ray*plane[:, None]
    radius = np.hypot(surface[:, 0], surface[:, 2])
    color = ground*(.48+np.exp(-radius*.36)*.92)[:, None]
    bounce = ray.copy()
    bounce[:, 1] *= -1
    rt = trace(name, surface+[0, .002, 0], bounce, 55)
    reflected = rt < 12
    color[reflected] += shade(name, surface[reflected]+bounce[reflected]*rt[reflected, None],
                              bounce[reflected], pigment)*.18
    color *= (1-.59*np.exp(-radius**2/.91))[:, None]
    color[hit] = shade(name, origin[hit]+ray[hit]*t[hit, None], ray[hit], pigment)
    color = color.reshape(height, width, 3)
    vignette = 1-.18*((xx/width-.5)**2+(yy/height-.5)**2)
    pixels = np.uint8(np.clip(255*(color/(.66+color))**.48*vignette[..., None], 0, 255))
    Image.fromarray(pixels).save(OUT / (name+".webp"), quality=87, method=6)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for subject in MATERIALS:
        studio(subject)
