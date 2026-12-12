// Filter the occlusion buffer along a surface. A box blur carries dark samples
// across silhouettes, where they read as a second outline against the background.
export function useDepthAwareOcclusionFilter(pass) {
  const material = pass.blurMaterial;
  material.uniforms.depthBuffer = { value: pass.normalRenderTarget.depthTexture };
  material.uniforms.cameraNear = { value: pass.camera.near };
  material.uniforms.cameraFar = { value: pass.camera.far };
  material.fragmentShader = /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D depthBuffer;
    uniform vec2 resolution;
    uniform float cameraNear;
    uniform float cameraFar;
    varying vec2 vUv;

    void main() {
      float depth = texture2D(depthBuffer, vUv).r;
      if (depth >= 1.0) {
        gl_FragColor = vec4(1.0);
        return;
      }
      float center = perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
      float tolerance = max(0.12, abs(center) * 0.012);
      float value = texture2D(tDiffuse, vUv).r;
      float total = 1.0;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          if (x == 0 && y == 0) continue;
          vec2 uv = vUv + vec2(float(x), float(y)) / resolution;
          float sampleDepth = texture2D(depthBuffer, uv).r;
          if (sampleDepth >= 1.0) continue;
          float sampleZ = perspectiveDepthToViewZ(sampleDepth, cameraNear, cameraFar);
          float weight = 1.0 - smoothstep(0.0, tolerance, abs(sampleZ - center));
          value += weight * texture2D(tDiffuse, uv).r;
          total += weight;
        }
      }
      gl_FragColor = vec4(vec3(value / total), 1.0);
    }
  `;
}

export function refreshOcclusionProjection(pass) {
  const { camera } = pass;
  for (const material of [pass.ssaoMaterial, pass.depthRenderMaterial, pass.blurMaterial]) {
    material.uniforms.cameraNear.value = camera.near;
    material.uniforms.cameraFar.value = camera.far;
  }
  pass.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
  pass.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
}
