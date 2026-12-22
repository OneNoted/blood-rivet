import sys
from pathlib import Path

import bmesh
import bpy


def check(name, dimensions, faces, vertices, volume, holes):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = Path(sys.argv[-1]) / f"{name}.stl"
    bpy.ops.wm.stl_import(filepath=str(path))
    obj = bpy.context.active_object
    assert tuple(obj.dimensions) == dimensions
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    assert all(e.is_contiguous and e.is_manifold for e in bm.edges)
    assert all(v.is_manifold for v in bm.verts)
    assert len(bm.faces) == faces and len(bm.verts) == vertices
    assert faces + vertices - len(bm.edges) == 2 - 2 * holes
    assert abs(bm.calc_volume(signed=True) - volume) < 0.01
    bm.free()
    print(f"Imported {name} and confirmed dimensions, manifold topology and signed volume")


check("fork", (84, 36, 6), 52, 28, 15630, 0)
check("flange", (76, 76, 5), 656, 320, 19771.44652, 5)
check("adjuster", (120, 24, 4), 468, 232, 9059.85776, 2)


def indicator():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = Path(sys.argv[-1]) / "indicator.obj"
    bpy.ops.wm.obj_import(filepath=str(path), forward_axis="Y", up_axis="Z")
    objects = bpy.context.scene.objects
    assert set(objects.keys()) == {"face", "axle", "pointer", "lower", "upper"}
    for obj in objects:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        assert all(e.is_contiguous and e.is_manifold for e in bm.edges)
        assert bm.calc_volume(signed=True) > 0
        bm.free()
    coords = [objects["pointer"].matrix_world @ v.co for v in objects["pointer"].data.vertices]
    assert any((v - type(v)((38.971, 22.5, 5.8))).length < 0.0001 for v in coords)
    print("Imported five OBJ parts and checked the pointer tip in world coordinates")


indicator()


def write_pair():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add(size=2, location=(20, -40, 6), scale=(3, 4, 1))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=8, depth=4, location=(-20, 1, -3))
    path = Path(sys.argv[-1]) / "pair.stl"
    bpy.ops.wm.stl_export(filepath=str(path), ascii_format=False)


write_pair()
