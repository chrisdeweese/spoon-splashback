# All geometry, studio lighting and shaders are generated from scratch. Units: 1 BU = 30 mm.
import bpy as B, math, os, sys, bmesh
from math import sin, cos, pi, sqrt, exp
from mathutils import Vector

root = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
preview = "preview" in args
B.ops.wm.read_factory_settings(use_empty=True)
s = B.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 6 if preview else 24
s.cycles.use_denoising = True
s.cycles.max_bounces = 7
s.cycles.transmission_bounces = 5
s.cycles.glossy_bounces = 4
s.cycles.diffuse_bounces = 2
s.cycles.sample_clamp_indirect = 5
s.render.use_stamp_filename = False
s.render.threads_mode = "FIXED"
s.render.threads = 5
s.render.resolution_x = 1000
s.render.resolution_y = 1250
s.render.resolution_percentage = 40 if preview else 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.image_settings.color_depth = "8"
s.render.film_transparent = False
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.unit_settings.scale_length = 0.03
s.world = B.data.worlds.new("Twilight")
s.world.color = (0.065, 0.104, 0.16)


def group(n):
    global col
    col = B.data.collections.new(n)
    s.collection.children.link(col)


def put(o):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    col.objects.link(o)
    return o


def mat(name, c, metal=0, rough=0.25):
    m = B.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*c, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    return m


def shader(m):
    return m.node_tree.nodes.get("Principled BSDF")


chrome = mat("Bright nickel | polished", (0.78, 0.84, 0.91), 1, 0.132)
silver = mat("Sterling | hand buffed", (0.89, 0.92, 0.97), 1, 0.137)
black = mat("Seal | graphite", (0.009, 0.017, 0.028), 0.35, 0.26)
china = mat("Pearl glaze", (0.26, 0.37, 0.52), 0, 0.19)
shader(china).inputs["Coat Weight"].default_value = 0.28
jet = mat("Water | laminar", (0.022, 0.62, 1), 0, 0.045)
p = shader(jet)
p.inputs["IOR"].default_value = 1.333
p.inputs["Transmission Weight"].default_value = 0.915
p.inputs["Emission Color"].default_value = (0.001, 0.08, 0.19, 1)
p.inputs["Emission Strength"].default_value = 0.63
# Cool grazing highlights keep the two edges of the stream readable at panel scale.
t = jet.node_tree
fr = t.nodes.new("ShaderNodeFresnel")
fr.inputs[0].default_value = 1.33
fr.location = (-800, 0)
grad = t.nodes.new("ShaderNodeValToRGB")
grad.location = (-575, 0)
grad.color_ramp.elements[0].color = (0.0, 0.046, 0.085, 1)
grad.color_ramp.elements[0].position = 0.032
grad.color_ramp.elements[1].position = 0.37
grad.color_ramp.elements[1].color = (0.15, 1.45, 2.2, 1)
t.links.new(fr.outputs[0], grad.inputs[0])
t.links.new(grad.outputs[0], p.inputs["Emission Color"])
for m, sc, r1, r2 in [
    (silver, 240, 0.105, 0.168),
    (chrome, 180, 0.106, 0.159),
    (china, 100, 0.16, 0.22),
]:
    t = m.node_tree
    n = t.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = sc
    n.inputs["Detail"].default_value = 2
    n.location = (-750, 0)
    r = t.nodes.new("ShaderNodeMapRange")
    r.location = (-520, 0)
    r.inputs["To Min"].default_value = r1
    r.inputs["To Max"].default_value = r2
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], shader(m).inputs["Roughness"])


def loft(name, rings, material, sub=0, cap=True):
    N = len(rings[0])
    V = [p for ring in rings for p in ring]
    F = [
        (i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j)
        for i in range(len(rings) - 1)
        for j in range(N)
    ]
    if cap:
        F += [tuple(range(N))[::-1], tuple(range(len(V) - N, len(V)))]
    me = B.data.meshes.new(name)
    me.from_pydata(V, [], F)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(me)
    bm.free()
    o = B.data.objects.new(name, me)
    col.objects.link(o)
    me.materials.append(material)
    for f in me.polygons:
        f.use_smooth = True
    if sub:
        d = o.modifiers.new("Silk", "SUBSURF")
        d.levels = sub
        d.render_levels = sub
    return o


def cyl(n, loc, r, h, m, be=0.015, rot=(0, 0, 0)):
    B.ops.mesh.primitive_cylinder_add(
        vertices=128, radius=r, depth=h, location=loc, rotation=rot
    )
    o = put(B.context.object)
    o.name = n
    o.data.materials.append(m)
    for f in o.data.polygons:
        f.use_smooth = len(f.vertices) == 4
    d = o.modifiers.new("Edge polish", "BEVEL")
    d.width = be
    d.segments = 5
    d.harden_normals = True
    return o


def angles(n):
    return [2 * pi * j / n for j in range(n)]


group("01 / Gooseneck")
x0 = -2.035
y0 = 1.75
R = math.hypot(x0, y0) / 2
u = -x0 / (2 * R)
v = -y0 / (2 * R)
h = 2.84
rings = []
for a, z in (
    [(0, -1.13)]
    + [(i * pi / 100, h + R * sin(pi * i / 100)) for i in range(101)]
    + [(pi, 2.61)]
):
    x = x0 + R * u * (1 - cos(a))
    y = y0 + R * v * (1 - cos(a))
    rings.append(
        [
            (
                x + 0.253 * (u * cos(a) * cos(b) - v * sin(b)),
                y + 0.253 * (v * cos(a) * cos(b) + u * sin(b)),
                z - 0.253 * sin(a) * cos(b),
            )
            for b in angles(112)
        ]
    )
loft("Continuous J bend", rings, chrome)
for i, (z, r, d, m, b) in enumerate(
    [
        (2.61, 0.25, 0.055, black, 0.006),
        (2.445, 0.28, 0.30, chrome, 0.024),
        (2.29, 0.234, 0.032, black, 0.008),
        (2.269, 0.221, 0.035, chrome, 0.009),
        (2.25, 0.19, 0.015, black, 0.005),
    ]
):
    cyl("Aerator %02d" % i, (0, 0, z), r, d, m, b)
for i, (z, r, d, m) in enumerate(
    [
        (-1.119, 0.268, 0.05, black),
        (-1.865, 0.357, 1.46, chrome),
        (-2.572, 0.455, 0.095, chrome),
        (-2.62, 0.42, 0.05, black),
    ]
):
    cyl("Mixer %02d" % i, (x0, y0, z), r, d, m, 0.02)
cyl("Mixer trim", (x0, y0, -1.95), 0.361, 0.03, black, 0.005)
group("02 / Cutlery")
# x, half breadth, edge elevation, dish depth, half thickness, crown
profile = [
    (-1.34, 0.009, 0.45, 0, 0.004, 0),
    (-1.336, 0.115, 0.448, 0.003, 0.018, 0),
    (-1.30, 0.29, 0.438, 0.031, 0.029, 0),
    (-1.19, 0.488, 0.427, 0.101, 0.036, 0),
    (-0.94, 0.713, 0.416, 0.227, 0.039, 0),
    (-0.58, 0.883, 0.407, 0.347, 0.041, 0),
    (-0.15, 0.96, 0.40, 0.406, 0.041, 0),
    (0.21, 0.961, 0.40, 0.396, 0.041, 0),
    (0.55, 0.887, 0.395, 0.335, 0.042, 0),
    (0.84, 0.737, 0.39, 0.22, 0.04, 0),
    (1.04, 0.527, 0.384, 0.097, 0.04, 0),
    (1.16, 0.337, 0.383, 0.036, 0.042, 0),
    (1.26, 0.205, 0.382, 0.01, 0.046, 0.012),
    (1.395, 0.135, 0.388, 0, 0.05, 0.019),
    (1.6, 0.12, 0.404, 0, 0.054, 0.02),
    (2, 0.131, 0.412, 0, 0.051, 0.022),
    (2.95, 0.191, 0.356, 0, 0.046, 0.026),
    (3.55, 0.241, 0.329, 0, 0.048, 0.03),
    (3.88, 0.26, 0.335, 0, 0.05, 0.031),
    (4.06, 0.223, 0.352, 0, 0.049, 0.025),
    (4.15, 0.132, 0.362, 0, 0.042, 0.014),
    (4.18, 0.053, 0.365, 0, 0.029, 0.005),
    (4.185, 0.005, 0.365, 0, 0.004, 0),
]


def sp(x, p):
    return math.copysign(abs(x) ** p, x)


rings = []
for x, w, z, d, t, c in profile:
    ring = []
    for a in angles(80):
        b = sp(cos(a), 0.56)
        ring.append(
            (
                x - 0.105 * max(x - 1.65, 0),
                w * b,
                z - (d - c) * (1 - b * b) + t * sp(sin(a), 0.52),
            )
        )
    rings.append(ring)
spoon = loft("Tablespoon | pivot at impact", rings, silver, 2)
for frame, angle in [(1, 0), (2, -35)]:
    spoon.rotation_euler.y = math.radians(angle)
    spoon.keyframe_insert(data_path="rotation_euler", frame=frame)
s.frame_start = 1
s.frame_end = 2
s.frame_set(1)
group("03 / Laminar flow")
rings = []
for j in range(181):
    z = 0.018 + j * 2.25 / 180
    ring = []
    for a in angles(112):
        r = (
            0.127
            + 0.049 * (z / 2.25) ** 2
            + 0.098 * exp(-34 * (z - 0.018))
            + 0.004 * sin(8 * a + 3 * z + 0.45 * sin(16 * z))
            + 0.002 * sin(13 * a - 5 * z + sin(z * 9))
            + 0.003 * sin(4 * a + 9 * z)
            + 0.0016 * cos(18 * a + 3 * z)
        )
        ring.append((r * cos(a), r * sin(a), z))
    rings.append(ring)
loft("Coherent water column", rings, jet, 1)
group("04 / Porcelain")
rings = []
for w, l, z in [
    (6, 4, -3.4),
    (6, 4, -2.35),
    (5.99, 3.99, -2.28),
    (5.91, 3.91, -2.25),
    (3.44, 2.79, -2.25),
    (3.33, 2.65, -2.25),
    (3.23, 2.55, -2.32),
    (3.19, 2.51, -2.46),
    (2.98, 2.3, -3.67),
    (2.76, 2.08, -3.97),
    (2.45, 1.77, -4.04),
    (0.1, 0.1, -4.05),
]:
    rings.append(
        [
            (0.8 + w * sp(cos(a), 0.51), -1.38 + l * sp(sin(a), 0.51), z)
            for a in angles(160)
        ]
    )
loft("Monolithic glazed basin", rings, china, 2, False).location.z = -0.37
group("05 / Light stage")
target = Vector((0.86, 0, 0.975))
view = Vector((0, -cos(0.485), sin(0.485)))
B.ops.object.camera_add(location=target + view * 20)
cam = put(B.context.object)
cam.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 57.5
cam.data.sensor_fit = "VERTICAL"
s.camera = cam
B.ops.mesh.primitive_plane_add(size=21, location=target - view * 11)
back = put(B.context.object)
back.rotation_euler = cam.rotation_euler
back.visible_shadow = False
back.visible_glossy = False
back.visible_diffuse = False
m = B.data.materials.new("Deep navy | radial falloff")
m.use_nodes = True
nt = m.node_tree
nt.nodes.clear()
co = nt.nodes.new("ShaderNodeTexCoord")
dist = nt.nodes.new("ShaderNodeVectorMath")
dist.operation = "DISTANCE"
dist.inputs[1].default_value = (0.46, 0.49, 0)
nt.links.new(co.outputs["UV"], dist.inputs[0])
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.017, 0.041, 0.077, 1)
ramp.color_ramp.elements[1].color = (0.003, 0.009, 0.019, 1)
ramp.color_ramp.elements[1].position = 0.40
ramp.color_ramp.interpolation = "EASE"
nt.links.new(dist.outputs["Value"], ramp.inputs[0])
em = nt.nodes.new("ShaderNodeEmission")
nt.links.new(ramp.outputs[0], em.inputs[0])
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(em.outputs[0], out.inputs[0])
back.data.materials.append(m)


def light(n, pos, w, h, power, col, aim=(0, 0, 1)):
    B.ops.object.light_add(type="AREA", location=pos)
    o = put(B.context.object)
    o.name = n
    o.data.shape = "RECTANGLE"
    o.data.size = w
    o.data.size_y = h
    o.data.energy = power
    o.data.color = col
    o.rotation_euler = (Vector(aim) - o.location).to_track_quat("-Z", "Y").to_euler()


light("Northbox", (-4, -4, 6), 4.5, 6, 450, (0.83, 0.92, 1))
light("Rim left", (-5, 2, 3), 1.2, 9, 525, (0.42, 0.73, 1))
light("Rim right", (5.8, 1.5, 3), 1.5, 9, 620, (0.65, 0.89, 1))
light("Window", (4, -6, 3), 2, 7, 380, (1, 0.96, 0.89))
light("Overhead strip", (0, 2, 7), 9, 1.1, 300, (0.83, 0.96, 1))
light("Edge line", (0, 5, 2), 7, 0.27, 60, (0.35, 0.75, 1))
light("Blade", (0, -4, 0), 6, 0.36, 60, (0.9, 0.96, 1))
if not preview:
    B.ops.wm.save_as_mainfile(filepath=os.path.join(root, "studio.blend"))
for frame, slug in [(1, "hero"), (2, "tilted")]:
    s.frame_set(frame)
    s.render.filepath = os.path.join(root, ("test-" if preview else "") + slug + ".png")
    B.ops.render.render(write_still=True)
