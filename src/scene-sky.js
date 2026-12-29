import * as THREE from 'three';

const palettes = {
  clear: [0x356da8, 0xc9e4ed, 0xffe0a8, 1],
  fog: [0x7e939d, 0xbdccc8, 0xe5d9ba, 0.18],
  rain: [0x465465, 0x9daab3, 0xc7d0d7, 0.08],
  dusk: [0x354373, 0xffab77, 0xff9d61, 0.8],
  duskFog: [0x61647b, 0xba9191, 0xf9ab85, 0.12],
  duskRain: [0x333b53, 0x817a91, 0xe6a289, 0.06],
  night: [0x071225, 0x273b58, 0x7095bf, 0],
  nightFog: [0x1e2734, 0x46505d, 0x7095bf, 0],
  nightRain: [0x101826, 0x313947, 0x7095bf, 0],
};

// Repeatable noise for the sky and its reflection. The dome and the reflection
// probe share a world-space horizon, including the far shore below eye level.
function skyNoise() {
  const bytes = new Uint8Array(256 * 256);
  let seed = 17;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const texture = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// `far`: how far off the sky is drawn. It must be beyond everything else there is to see.
export function createSceneSky(renderer, scene, sunDirection, lake, far = 70) {
  const uniforms = {
    noiseMap: { value: skyNoise() },
    haze: { value: 0 },
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunlight: { value: new THREE.Color() },
    sunStrength: { value: 0 },
    sunDirection: { value: new THREE.Vector3(...sunDirection).normalize() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        #ifdef LAKE
          skyDirection = (modelMatrix * vec4(position,1.0)).xyz - cameraPosition;
        #else
          skyDirection = position;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 skyDirection;
      uniform vec3 zenith, horizon, sunlight, sunDirection;
      uniform float sunStrength, haze;
      uniform sampler2D noiseMap;
      float grain(vec2 p) { return texture2D(noiseMap, p/256.0).r; }
      float detail(vec2 p) {
        return grain(p)*0.52 + grain(p*2.1)*0.26 + grain(p*4.3)*0.14 + grain(p*9.2)*0.08;
      }
      void main() {
        vec3 ray = normalize(skyDirection);
        #ifdef LAKE
          vec2 water = (skyDirection+cameraPosition).xz;
          float ripple = detail(water*vec2(1.8,12.0)) - 0.5;
          float slope = detail(water*vec2(0.9,4.0)) - 0.5;
          #ifdef WIDE
            // Far ripples are finer than a pixel and would sparkle.
            float calm = 1.0/(1.0+dot(skyDirection,skyDirection)/900.0);
            ripple *= calm; slope *= 0.15+0.85*calm;
          #endif
          ray.y = -ray.y + ripple*0.14 + slope*0.09;
          ray = normalize(ray);
        #endif
        float height = pow(max(ray.y, 0.0), 0.55);
        float towardSun = max(dot(ray, sunDirection), 0.0);
        float glow = 0.45 * pow(towardSun, 16.0);
        float disc = 2.5 * smoothstep(0.9993, 0.9997, towardSun);
        vec3 color = mix(horizon, zenith, height);
        if (ray.y > 0.0) {
          vec2 cloudUV = ray.xz * vec2(2.7,4.2) / (ray.y+0.09);
          float clouds = smoothstep(0.46,0.78,detail(cloudUV)) * smoothstep(0.025,0.27,ray.y);
          vec3 silver = mix(horizon, sunlight, sunStrength*(0.16+0.6*glow));
          color = mix(color, silver*1.35, clouds*(0.84-0.5*haze));
        }
        color += sunlight * sunStrength * (glow + disc);
        if (ray.y < 0.22) {
          vec2 heading = normalize(ray.xz+vec2(0.00001));
          float ridge = 0.045 + 0.13*detail(heading*4.2);
          float crown = 0.01 + 0.084*detail(heading*14.0) + 0.019*detail(heading*174.0);
          float trees = detail(heading*(88.0 + ray.y*42.0));
          vec3 mist = horizon + sunlight*sunStrength*glow;
          vec3 farBank = mist*vec3(0.42,0.51,0.56);
          vec3 nearBank = mist*vec3(0.12,0.22,0.17)*(0.52 + trees);
          color = mix(color,farBank,(1.0-haze)*(1.0-smoothstep(ridge-0.004,ridge,ray.y)));
          color = mix(color,nearBank,(1.0-haze)*(1.0-smoothstep(crown-0.002,crown,ray.y)));
        }
        #ifdef LAKE
          color = mix(color, horizon*vec3(0.07,0.24,0.29),0.33+0.44*max(0.0,ray.y));
          color *= 0.78 + 0.42*ripple;
        #endif
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new THREE.SphereGeometry(70, 24, 12);
  const dome = new THREE.Mesh(geometry, material);
  dome.visible = false; dome.scale.setScalar(far / 70);
  dome.renderOrder = 1; // Shade only the sky left visible behind opaque geometry.
  scene.add(dome);

  // Continue the painted strip to the far bank in first person. Reflect
  // the same sky at the waterline without rendering a second scene.
  let water;
  if (lake) {
    const waterMaterial = new THREE.ShaderMaterial({
      uniforms, defines: { LAKE: 1, ...(lake.outline ? { WIDE: 1 } : {}) }, vertexShader: material.vertexShader, fragmentShader: material.fragmentShader,
    });
    const shape = lake.outline && new THREE.Shape(lake.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    water = new THREE.Mesh(shape ? new THREE.ShapeGeometry(shape) : new THREE.PlaneGeometry(96, 56), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    if (shape) water.position.y = lake.elevation;
    else water.position.set(lake.center[0], lake.elevation + 0.02, lake.center[1] + lake.size[1]/2 - 28);
    scene.add(water);
  }
  const capture = new THREE.Scene();
  capture.add(new THREE.Mesh(geometry, material));
  let generator;
  let environment;
  let currentPalette;
  return {
    update(camera, enabled, time, weather, direction) {
      dome.visible = enabled;
      if (water) water.visible = enabled;
      if (!enabled) {
        scene.environment = null;
        return;
      }
      dome.position.copy(camera.position);
      const suffix = weather === 'fog' ? 'Fog' : weather === 'rain' ? 'Rain' : '';
      const palette = time === 'day' ? palettes[weather] ?? palettes.clear : palettes[time+suffix] ?? palettes[time];
      if (palette !== currentPalette) {
        const [zenith, horizon, sunlight, strength] = palette;
        uniforms.zenith.value.setHex(zenith);
        uniforms.horizon.value.setHex(horizon);
        uniforms.sunlight.value.setHex(sunlight);
        uniforms.sunStrength.value = strength;
        uniforms.haze.value = weather === 'fog' ? 0.84 : weather === 'rain' ? 0.36 : 0;
        uniforms.sunDirection.value.set(...direction).normalize();
        generator ??= new THREE.PMREMGenerator(renderer);
        const next = generator.fromScene(capture, 0, 0.1, 100, { size: 128 });
        environment?.dispose();
        environment = next;
        currentPalette = palette;
      }
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.35;
    },
    dispose() {
      environment?.dispose();
      generator?.dispose();
      scene.remove(dome);
      uniforms.noiseMap.value.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
