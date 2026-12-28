import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

/**
 * Smooth edges for the weaker computers. The card's own way of it (four samples to every pixel) takes a graphics chip
 * that shares the computer's memory longer than all the rest of the picture. Here the picture is drawn plain, aside,
 * and its edges are found and smoothed on the way to the screen.
 */
export function buildSmooth(renderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2() } },
    vertexShader: FXAAShader.vertexShader,
    // (Gentler with what is thinner than a pixel: the writing on the screens stays sharp.)
    fragmentShader: FXAAShader.fragmentShader.replace('_SubpixelBlending = 1.0', '_SubpixelBlending = 0.55').replace('texture( tex2D, uv )', 'textureLod( tex2D, uv, 0.0 )'),
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const quad = new FullScreenQuad(material);
  const size = new THREE.Vector2();
  let picture = null;
  const fit = () => {
    renderer.getDrawingBufferSize(size);
    if (picture?.width === size.x && picture.height === size.y) return;
    picture?.dispose();
    picture = new THREE.WebGLRenderTarget(size.x, size.y, { stencilBuffer: true });
    // (Drawn as though for the screen, with the very same shaders. Its colours are told only once the card has made
    // room for it, or the card would convert them as well.)
    renderer.initRenderTarget(picture);
    picture.isXRRenderTarget = true;
    picture.texture.colorSpace = renderer.outputColorSpace;
    material.uniforms.tDiffuse.value = picture.texture;
    material.uniforms.resolution.value.set(1 / size.x, 1 / size.y);
  };
  return {
    draw(paint) {
      fit();
      renderer.setRenderTarget(picture);
      paint();
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      picture?.dispose();
      material.dispose();
      quad.dispose();
    }
  };
}
