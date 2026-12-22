import sys

import bmesh
import bpy


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.stl_import(filepath=sys.argv[-1])
obj = bpy.context.active_object
assert tuple(obj.dimensions) == (84, 36, 6)
bm = bmesh.new()
bm.from_mesh(obj.data)
assert all(e.is_contiguous and e.is_manifold for e in bm.edges)
assert len(bm.faces) == 52 and len(bm.verts) == 28
assert abs(bm.calc_volume(signed=True) - 15630) < 0.001
bm.free()
print("Imported the fork in Blender and confirmed dimensions, manifold topology and signed volume")
