# HORIZON — Cortometraje Cinematográfico 3D

**Autoría:** Álvaro García Suárez  
**Enlace al proyecto en CodeSandbox:** https://codesandbox.io/p/sandbox/entrega-s11-6d4n93  
**Vídeo de la entrega (Full HD 1920×1080):** [VideoAlvaroGarciaSuarez.mkv](media/VideoAlvaroGarciaSuarez.mkv)

![Secuencia completa de HORIZON](media/horizon_sequence.gif)

## Inspiración

La obra está inspirada en el **espacio profundo** y en la película **Interstellar**: desde la estética visual de un agujero negro parecido a *Gargantua* con su disco de acreción, hasta la nave de exploración *ODYSSEY-IX*, la maniobra de asistencia gravitatoria rozando el horizonte de sucesos y el salto hiperespacial final.

## Galería de Actos

| Acto I · Horizonte de Sucesos | Acto II · ODYSSEY-IX |
| :---: | :---: |
| ![Acto I — HORIZON y Gargantua](media/act1_horizon.png) | ![Acto II — Nave ODYSSEY-IX](media/act2_odyssey.png) |

| Acto III · Gravity Slingshot | Acto IV · Salto Hiperespacial |
| :---: | :---: |
| ![Acto III — Asistencia Gravitatoria](media/act3_slingshot.png) | ![Acto IV — Salto Hiperespacial](media/act4_hyperjump.png) |

## Qué se ha implementado

- **Agujero Negro con Shaders GLSL propios**:
  - Horizonte de sucesos negro absoluto con anillo de fotones Fresnel en el borde.
  - Disco de acreción con rotación.
  - Anillo de lente gravitacional orientado dinámicamente hacia la cámara.
- **Nave *ODYSSEY-IX* procedural de alto detalle**:
  - Fuselaje y toberas parabólicas esculpidas con `LatheGeometry` y texturas procedurales con *bump map* (paneles de titanio, remaches, tanques criogénicos en manta térmica dorada MLI y paneles solares fotovoltaicos).
  - Anillo centrífugo modular de 12 cápsulas presurizadas en rotación continua.
  - Alas solares articuladas que se pliegan antes del salto hiperespacial y chorros de plasma iónico con shader GLSL.
- **Cinturón de meteoritos esculpidos**:
  - 3 variantes de asteroides de alta resolución con cráteres 3D reales y textura basáltica con *bump map*, manteniendo un corredor orbital seguro respecto a la trayectoria de la nave.

## Fuentes y bibliotecas utilizadas

- [Three.js](https://threejs.org/) (`three@0.170.0`, `EffectComposer`, `UnrealBloomPass`, `OutputPass`)
- [Tween.js](https://github.com/tweenjs/tween.js) (`@tweenjs/tween.js@23.1.3`)
- [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) para el dron ambiental espacial

## Asistencia con herramientas de IA

Para el desarrollo de este prototipo se contó con asistencia de IA (**Antigravity / Gemini**) en la ideación de la secuencia cinematográfica, la redacción de los *shaders* GLSL del disco de acreción y las plumas iónicas, la generación de texturas procedurales con *bump map* para la nave y los asteroides, y la depuración de las normales de `LatheGeometry`.

## Ejecución local

Al usar módulos ES nativos (`<script type="module">`) sin `npm` ni `vite`, basta servir la carpeta con cualquier servidor HTTP estático:

```bash
python -m http.server 8080
```

Y abrir `http://localhost:8080/` en el navegador.
