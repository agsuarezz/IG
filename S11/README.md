# HORIZON — Cortometraje Cinematográfico 3D

Animación cinematográfica en **Three.js** y **Tween.js**, desarrollada íntegramente en **HTML, CSS y JavaScript vanilla** (sin `npm` ni empaquetadores, mediante `importmap` vía CDN).

🔗 **Enlace al proyecto en CodeSandbox:** [Abrir HORIZON en CodeSandbox](https://codesandbox.io/p/sandbox/horizon-interstellar-3d-xxxxxx)

![Secuencia completa de HORIZON](media/horizon_sequence.gif)

## Inspiración

La obra está inspirada en el **espacio profundo** y en la película ***Interstellar***: desde la estética visual de un agujero negro supermasivo tipo *Gargantua* con su disco de acreción luminoso y lente gravitacional, hasta la nave de exploración *ODYSSEY-IX* con anillo centrífugo giratorio (inspirado en la *Endurance*), la maniobra de asistencia gravitatoria (*gravity slingshot*) rozando el horizonte de sucesos y el salto hiperespacial final.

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
  - Disco de acreción con rotación diferencial kepleriana, ruido procedural *FBM* y efecto Doppler relativista.
  - Anillo de lente gravitacional (*Einstein ring*) orientado dinámicamente hacia la cámara.
- **Nave *ODYSSEY-IX* procedural de alto detalle**:
  - Fuselaje y toberas parabólicas esculpidas con `LatheGeometry` y texturas procedurales con *bump map* (paneles de titanio, remaches, tanques criogénicos en manta térmica dorada MLI y paneles solares fotovoltaicos).
  - Anillo centrífugo modular de 12 cápsulas presurizadas en rotación continua.
  - Alas solares articuladas que se pliegan antes del salto hiperespacial y chorros de plasma iónico con shader GLSL.
- **Cinturón de meteoritos esculpidos**:
  - 3 variantes de asteroides de alta resolución con cráteres 3D reales y textura basáltica con *bump map*, manteniendo un corredor orbital seguro respecto a la trayectoria de la nave.
- **Dirección cinematográfica de 5 actos (`Tween.js` + `UnrealBloomPass`)**:
  - Secuencia automática en bucle continuo de 36 segundos en formato anamórfico **2.39:1** con fundidos a negro, travellings, ángulo holandés, micro-vibración de cámara, estela de partículas, líneas radiales de hiperespacio y banda sonora ambiental opcional generada por **Web Audio API** (botón `🔇 / 🔊` en la esquina superior derecha).

## Cómo ejecutar

Al utilizar módulos ES nativos (`<script type="module">`), basta con servir la carpeta mediante cualquier servidor HTTP estático local:

```bash
python -m http.server 8080
```

Y abrir `http://localhost:8080/` en el navegador (o usar la extensión **Live Server** de VS Code sobre `index.html`).

## Fuentes y bibliotecas utilizadas

- [Three.js](https://threejs.org/) (`three@0.170.0`, `EffectComposer`, `UnrealBloomPass`, `OutputPass`)
- [Tween.js](https://github.com/tweenjs/tween.js) (`@tweenjs/tween.js@23.1.3`)
- [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) para el dron ambiental espacial
