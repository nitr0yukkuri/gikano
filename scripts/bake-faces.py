"""Run from the repo root with blender -b -t 2 --factory-startup -P scripts/bake-faces.py."""
import json
import struct
from pathlib import Path

import bpy
import numpy as np

# Eye centre, half width, lower and upper lash, maximum depth, mouth height (mm).
faces = {
    'rust': (36, 20, 1355, 1376, 76, 1320),
    'javascript': (40, 23, 1368, 1393, 102, 1330),
    'c': (37, 21, 1384, 1408, 84, 1348),
    'assembly': (36, 20, 1376, 1396, 110, 1343),
}


def smooth(t):
    v = np.clip(t, 0, 1)
    return v * v * (3 - 2 * v)


def bake(name, cx, width, bottom, top, depth, mouth):
    folder = Path('public/models') / name
    data = (folder / f'{name}.vrm').read_bytes()
    length, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20 + length])
    prim = next(p for p in doc['meshes'][0]['primitives']
                if name != 'rust' or doc['materials'][p['material']]['name'] == 'Material_tripo_part_4')
    acc = doc['accessors'][prim['attributes']['POSITION']]
    view = doc['bufferViews'][acc['bufferView']]
    assert acc['componentType'] == 5126 and view.get('byteStride', 12) == 12
    offset = length + 28 + view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    points = np.frombuffer(data, '<f4', acc['count'] * 3, offset).reshape(-1, 3)
    # Preserve glTF indices including duplicate vertices along UV seams.
    region = (np.abs(points[:, 0]) < .085) & (points[:, 1] > 1.29) & (points[:, 2] > .035)
    indices = np.flatnonzero(region)
    base = points[indices] * 1000
    x, y, z = base.T
    u = (np.abs(x) - cx) / width
    mask = smooth((1.32 - np.abs(u)) / .45) * smooth((depth + 5 - z) / 6)
    centre = (bottom + top) / 2
    lid = mask * smooth((top + 15 - y) / 14) * smooth((y - bottom + 13) / 13)
    close = (centre - 2 + 4 * u**2 - y) * lid * .97
    close += smooth((y - top + 3) / 6) * 1.4 * lid
    if name == 'javascript':
        close[:] = 0  # use the artist's existing Blink
    brow = mask * smooth((y - top) / 8) * smooth((top + 30 - y) / 10) * 5
    puff = smooth(1 - ((np.abs(x) - 42) / 32)**2 - ((y - mouth - 10) / 24)**2) * 5
    gaze = mask * smooth((y - bottom + 3) / 10) * smooth((top - y + 1) / 9) * 3

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(base, [], [])
    obj = bpy.data.objects.new(name, mesh)
    obj.shape_key_add(name='Basis')
    channels = []
    for key, axis, delta in [('Blink', 1, close), ('Brow', 1, brow), ('Puff', 2, puff), ('Look', 0, gaze)]:
        shape = obj.shape_key_add(name=key, from_mix=False)
        target = base.copy()
        target[:, axis] += delta
        shape.data.foreach_set('co', target.ravel())
        shape.data.foreach_get('co', target.ravel())
        channels.append(target[:, axis] - base[:, axis])
    # One signed byte per key in 0.125 mm units. Only store affected vertices.
    packed = np.clip(np.rint(np.stack(channels, axis=1) * 8), -127, 127).astype('i1')
    active = np.any(packed, axis=1)
    records = np.empty(active.sum(), dtype=[('index', '<u4'), ('weights', 'i1', 4)])
    records['index'], records['weights'] = indices[active], packed[active]
    (folder / 'face.bin').write_bytes(struct.pack('<I', len(points)) + records.tobytes())
    print(name, len(records), 'face vertices')


for character, dimensions in faces.items():
    bake(character, *dimensions)
