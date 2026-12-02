// Small additions to Three.js materials:
//  - translucency: light shining through thin petals from behind
//    (strongest at the thin edges), which real petals do;
//  - flex: bends a petal along its length in the vertex shader, so petals
//    curl softly in the wind instead of swinging like stiff cards.
import * as THREE from 'three';

const FLEX_VERTEX = `
#include <begin_vertex>
{
  float k = max(transformed.x, 0.0) / uLen;
  transformed.z -= uFlex * k * k * uLen;
  transformed.x -= uFlex * uFlex * k * k * k * uLen * 0.15;
}`;

const TRANSLUCENT_FRAGMENT = `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 trans = vec3(0.0);
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 tL = directionalLights[i].direction;
    // light coming through toward the viewer
    float through = pow(saturate(dot(geometryViewDir, -normalize(tL + geometryNormal * 0.35))), 3.0);
    // light hitting the far side of this thin surface
    float behind = saturate(-dot(geometryNormal, tL));
    trans += directionalLights[i].color * (through * 0.7 + behind * 0.12);
  }
  float thin = 1.0;
  #ifdef USE_MAP
    float edge = abs(vMapUv.y * 2.0 - 1.0);
    thin = mix(0.55, 1.6, edge * edge);
  #endif
  reflectedLight.directDiffuse += trans * thin * uTransK * diffuseColor.rgb * uTransTint;
}
#endif`;

// uniforms: { uFlex, uLen, uTransK, uTransTint } (objects with .value)
export function petalShading(material, uniforms, { flex = true, translucent = true } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (flex) {
      shader.vertexShader = 'uniform float uFlex;\nuniform float uLen;\n' + shader.vertexShader.replace('#include <begin_vertex>', FLEX_VERTEX);
    }
    if (translucent) {
      shader.fragmentShader = 'uniform float uTransK;\nuniform vec3 uTransTint;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', TRANSLUCENT_FRAGMENT);
    }
  };
  material.customProgramCacheKey = () => `petal-${flex ? 1 : 0}${translucent ? 1 : 0}`;
  return material;
}

export function makePetalUniforms(L, transK, tint) {
  return {
    uFlex: { value: 0 },
    uLen: { value: L },
    uTransK: { value: transK },
    uTransTint: { value: new THREE.Color(tint) },
  };
}
