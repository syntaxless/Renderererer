# Renderererer

A browser-based product rendering studio for applying materials and labels, positioning 3D models, and exporting repeatable transparent PNG product shots.

## Live site

This repository deploys automatically to GitHub Pages from the `main` branch.

## Supported model formats

- GLB and GLTF (recommended for embedded materials)
- 3MF
- OBJ with optional MTL and texture files
- STL
- FBX
- USDZ

## Product-shot workflow

- Select individual model parts and apply an electronics-focused material library
- Auto-assign common plastics, rubber, metals, coatings, labels, and clear parts from part names
- Tune color, roughness, metalness, clearcoat, transmission, IOR, opacity, reflections, and procedural surface detail
- Save, update, delete, import, and export reusable custom material presets
- Add color, normal, roughness, metalness, and ambient-occlusion textures to UV-mapped parts
- Place color-accurate transparent PNG or SVG labels exported from Illustrator, with fine positioning and flip controls
- Automatically center imported models around a stable three-axis pivot, with advanced manual correction when source geometry is offset
- Create exploded views with per-part inclusion, quick reassembly and framing, and model-specific saved presets
- Keep placed labels attached to their model part while the assembly is exploded
- Turn assembled or exploded models into patent-style marketing illustrations with white fills, black linework, orthographic framing, and adjustable edge detail
- Save reusable appearance and camera setups
- Export high-resolution transparent PNGs or all nine preset angles as a ZIP

The app runs entirely in the browser. Model files stay on the local device.
