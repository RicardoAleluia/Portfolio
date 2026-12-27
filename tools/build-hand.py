# Rigs the "Hand - Realistic" of Blender Studio's Human Base Meshes bundle (CC0, by Dan Ulrich) and
# writes public/hand/right.glb, which src/holo/hand.js poses.
#
#   blender -b --factory-startup --disable-autoexec human_base_meshes_bundle.blend --python tools/build-hand.py -- public/hand/right.glb
#
# The mesh's own axes, metres: the fingers point to -z, the palm to +y, the thumb to +x.
import sys

import bpy
from mathutils import Vector

out = sys.argv[-1]
MM = 0.001
# Where the joints are, measured on slices of the mesh: a finger's knuckle, middle joint, last joint and tip.
CHAINS = {
    'index': [(33, -2, -98), (46.6, -1.6, -146), (50.8, 6.2, -167), (53.6, 14, -191)],
    'middle': [(10, -5, -102), (14.2, -2.8, -151), (17.5, 6.6, -178), (19, 14.6, -204)],
    'ring': [(-10.5, -2, -98), (-14, 0.4, -143), (-13.1, 11.6, -169), (-11.6, 21, -196)],
    'little': [(-33, 5, -91), (-41.5, 9, -122), (-47.6, 14.2, -141), (-50.6, 21, -165)],
    'thumb': [(27, 12, -24), (58, 18.5, -63), (73, 22.6, -87), (87.5, 25, -112)],
}
WRIST = (0, 0.5, -4)
ELBOW = (4, -7, 78)

source = bpy.data.objects['Hand  - Realistic']
hand = source.copy()
hand.data = source.data.copy()
hand.name = hand.data.name = 'hand'
scene = bpy.data.scenes.new('hand')
bpy.context.window.scene = scene
scene.collection.objects.link(hand)
hand.parent = None
hand.matrix_world.identity()
for m in hand.modifiers:
    m.levels = m.total_levels
bpy.context.view_layer.objects.active = hand
hand.select_set(True)
for m in list(hand.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)

rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
bones = rig.data.edit_bones


def bone(name, head, tail, parent=None):
    b = bones.new(name)
    b.head, b.tail = Vector(head) * MM, Vector(tail) * MM
    b.parent = parent
    return b


palm = bone('palm', WRIST, (4, -2, -60))
bone('forearm', WRIST, ELBOW, palm)
for name, joints in CHAINS.items():
    parent = palm
    for i in range(3):
        parent = bone(f'{name}{i}', joints[i], joints[i + 1], parent)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
hand.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# One more level of the surface, the weights following it.
bpy.context.view_layer.objects.active = hand
smooth = hand.modifiers.new('smooth', 'SUBSURF')
smooth.levels = 1
with bpy.context.temp_override(object=hand):
    bpy.ops.object.modifier_move_to_index(modifier='smooth', index=0)
    bpy.ops.object.modifier_apply(modifier='smooth')
hand.data.materials.clear()
for p in hand.data.polygons:
    p.use_smooth = True
print('VERTS', len(hand.data.vertices), [g.name for g in hand.vertex_groups], sum(1 for v in hand.data.vertices if not v.groups))
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=True, export_yup=False, export_animations=False,
    export_texcoords=False, export_materials='NONE', export_skins=True, export_def_bones=False,
)
