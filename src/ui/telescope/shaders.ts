/** Todo lo que se dibuja en el ocular va en partes del campo: 1 es del centro al borde. */

/** Anillos de Saturno, en radios suyos: el C, casi transparente; el B; el hueco de Cassini; y el A. */
const RINGS = /* glsl */ `
  float edge(float r, float from, float to) {
    float soft = max(0.01, fwidth(r));
    return smoothstep(from - soft * 0.5, from + soft * 0.5, r) - smoothstep(to - soft * 0.5, to + soft * 0.5, r);
  }
  float ringAt(float r) {
    // Las rayas finas se funden cuando no caben en un píxel.
    float fine = 1.0 - smoothstep(0.006, 0.02, fwidth(r));
    float grain = 0.9 + 0.1 * fine * sin(r * 95.0) * sin(r * 41.0 + 1.0);
    float gap = 1.0 - 0.7 * edge(r, 2.205, 2.23);
    return (edge(r, 1.24, 1.53) * 0.25 + edge(r, 1.52, 1.95) * 0.95 + edge(r, 2.03, 2.27) * 0.68 * gap) * grain;
  }
`;

export const GLOBE_VERTEX = /* glsl */ `
  uniform float flat_;
  varying vec3 local; varying vec2 at; varying vec3 face;
  void main() {
    local = position;
    at = uv;
    face = normalize(mat3(modelMatrix) * (position / vec3(1.0, 1.0 - flat_, 1.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(1.0, 1.0 - flat_, 1.0), 1.0);
  }
`;
export const GLOBE_FRAGMENT = /* glsl */ `
  uniform sampler2D map; uniform float mapped; uniform vec3 color; uniform float gain;
  uniform sampler2D heights; uniform float relief;
  uniform vec3 sun; uniform vec3 sunView; uniform float isSun; uniform float rocky;
  uniform vec4 others[6]; uniform float ringed;
  uniform vec3 offset; uniform float umbra; uniform float penumbra;
  uniform vec3 sky;
  varying vec3 local; varying vec2 at; varying vec3 face;
  ${RINGS}
  void main() {
    vec3 ground = mapped > 0.5 ? texture2D(map, at).rgb : color;
    float toward = max(face.z, 0.0);
    if (isSun > 0.5) {
      // Con el filtro puesto. Hacia el borde se ven capas más altas y más frías.
      float limb = 0.35 + 0.65 * pow(toward, 0.55);
      gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.36), ground * 1.5, 0.22) * limb, 1.0);
      #include <colorspace_fragment>
      return;
    }
    vec3 normal = normalize(local);
    if (relief > 0.0) {
      float e = 1.0 / 1024.0;
      float across = max(sqrt(1.0 - normal.y * normal.y), 0.08);
      vec3 east = vec3(normal.z, 0.0, -normal.x) / across;
      vec3 north = cross(normal, east);
      float du = texture2D(heights, at + vec2(e, 0.0)).r - texture2D(heights, at - vec2(e, 0.0)).r;
      float dv = texture2D(heights, at + vec2(0.0, 2.0 * e)).r - texture2D(heights, at - vec2(0.0, 2.0 * e)).r;
      normal = normalize(normal - relief * (east * du / (2.0 * e * 6.2832 * across) + north * dv / (4.0 * e * 3.1416)));
    }
    // Pasada la raya de la noche solo asoman las cumbres más cercanas a ella.
    float height = dot(normal, sun) * smoothstep(-0.1, -0.02, dot(normalize(local), sun));
    // La roca se ve casi igual de clara hasta el borde; las nubes se oscurecen poco a poco.
    float low = smoothstep(0.0, 0.04, height) * max(height, 0.0);
    float rock = 2.0 * low / (low + toward + 0.05);
    float cloud = pow(max(height, 0.0), 0.75) * (0.55 + 0.45 * pow(toward, 0.6));
    float lit = mix(cloud, rock, rocky);
    for (int i = 0; i < 6; i++) {
      if (others[i].w <= 0.0) continue;
      vec3 gap = others[i].xyz - local;
      float ahead = dot(gap, sun);
      if (ahead <= 0.0) continue;
      float d = length(gap - sun * ahead);
      lit *= smoothstep(others[i].w * 0.8, others[i].w * 1.15, d);
    }
    if (ringed > 0.5) {
      float t = -local.y / sun.y;
      if (t > 0.0) lit *= 1.0 - 0.75 * ringAt(length((local + sun * t).xz));
    }
    vec3 light = vec3(1.0);
    if (penumbra > 0.0) {
      vec3 spot = offset + face;
      float d = length(spot - sunView * dot(spot, sunView));
      float part = clamp((d - umbra) / max(penumbra - umbra, 1e-4), 0.0, 1.0);
      float inward = clamp(d / max(umbra, 1e-4), 0.0, 1.0);
      vec3 red = mix(vec3(0.16, 0.024, 0.01), vec3(0.5, 0.17, 0.07), pow(inward, 2.5));
      light = mix(red, vec3(1.0), part * step(umbra, d));
    }
    gl_FragColor = vec4(ground * gain * lit * light + sky, 1.0);
    #include <colorspace_fragment>
  }
`;

export const RING_VERTEX = /* glsl */ `
  varying vec3 local;
  void main() {
    local = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
export const RING_FRAGMENT = /* glsl */ `
  uniform vec3 sun; uniform vec3 sky; varying vec3 local;
  ${RINGS}
  void main() {
    float dense = ringAt(length(local.xz));
    float behind = dot(local, sun);
    float shade = behind < 0.0 ? smoothstep(0.95, 1.0, length(local - sun * behind)) : 1.0;
    gl_FragColor = vec4(vec3(0.86, 0.75, 0.56) * (0.04 + 0.96 * shade) + sky, dense);
    #include <colorspace_fragment>
  }
`;

const AIM = /* glsl */ `
  uniform vec3 way; uniform vec3 right; uniform vec3 up; uniform float field;
  vec3 seen(vec3 to) {
    float deep = dot(to, way);
    return deep > 0.5 ? vec3(dot(to, right), dot(to, up), 0.0) / (deep * field) : vec3(9.0, 9.0, 0.0);
  }
`;
export const STARS_VERTEX = /* glsl */ `
  attribute float magnitude; attribute vec3 color;
  uniform float ratio; uniform float faintest;
  varying vec3 shade;
  ${AIM}
  void main() {
    // Las que piden más abertura no se ven.
    shade = color * clamp(1.5 - magnitude * 0.1, 0.45, 1.4) * (1.0 - smoothstep(faintest - 1.0, faintest, magnitude));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(seen(position).xy, -900.0, 1.0);
    // Una estrella está tan lejos que nunca pasa de ser un punto: las brillantes solo deslumbran más.
    gl_PointSize = ratio * clamp(46.0 - magnitude * 4.6, 9.0, 52.0);
  }
`;
export const STARS_FRAGMENT = /* glsl */ `
  uniform float fade; varying vec3 shade;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    // El punto, y los anillos que dibuja la luz al pasar por la boca del tubo.
    float ring = exp(-pow((r - 0.42) * 14.0, 2.0)) * 0.13 + exp(-pow((r - 0.68) * 14.0, 2.0)) * 0.05;
    float core = exp(-r * r * 42.0) * 1.5;
    gl_FragColor = vec4((shade * (core * 0.8 + ring) + vec3(core * 0.35)) * fade * smoothstep(1.0, 0.8, r), 1.0);
    #include <colorspace_fragment>
  }
`;

/** Una foto del cielo con el norte arriba y el este a la izquierda, de `wide` rad de lado. */
export const PHOTO_VERTEX = /* glsl */ `
  uniform vec3 center; uniform vec3 east; uniform vec3 north; uniform float wide; uniform float layer;
  varying vec2 at;
  ${AIM}
  void main() {
    at = position.xy + 0.5;
    vec3 to = center + (north * position.y - east * position.x) * wide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(seen(normalize(to)).xy, layer, 1.0);
  }
`;
export const PHOTO_FRAGMENT = /* glsl */ `
  uniform sampler2D map; uniform float fade; uniform float soft; varying vec2 at;
  void main() {
    vec2 away = abs(at - 0.5) * 2.0;
    // Se funde en redondo con lo de detrás, que tiene otro fondo.
    float edge = 1.0 - smoothstep(soft, 1.0, length(away));
    gl_FragColor = vec4(texture2D(map, at).rgb, edge * fade);
    #include <colorspace_fragment>
  }
`;

export const LENS_VERTEX = /* glsl */ `
  varying vec2 at;
  void main() {
    at = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** `blur`, `violet` y `shake`, en partes de la imagen. */
export const LENS_FRAGMENT = /* glsl */ `
  uniform sampler2D image; uniform vec2 flip;
  uniform float blur; uniform float violet; uniform float fringe; uniform float shake;
  uniform float gain; uniform float tint; uniform float glow; uniform float time;
  varying vec2 at;
  void main() {
    vec2 spot = (at - 0.5) * flip + 0.5;
    // El aire mueve cada trozo por su lado.
    spot += shake * vec2(
      sin(time * 7.3 + spot.y * 23.0) + sin(time * 11.7 + spot.x * 31.0),
      sin(time * 8.9 + spot.x * 27.0) + sin(time * 12.1 + spot.y * 19.0)
    );
    vec3 sharp = vec3(0.0); vec3 wide = vec3(0.0); float all = 0.0;
    for (int i = 0; i < 48; i++) {
      float r = sqrt((float(i) + 0.5) / 48.0) * 2.3;
      float turn = float(i) * 2.399963;
      vec2 to = vec2(cos(turn), sin(turn)) * r;
      float weight = exp(-0.5 * r * r);
      all += weight;
      sharp += texture2D(image, spot + to * blur).rgb * weight;
      if (fringe > 0.0) wide += texture2D(image, spot + to * (blur + violet * 0.5)).rgb * weight;
    }
    sharp /= all; wide /= all;
    // Las lentes corrientes juntan el verde, y dejan fuera de foco el rojo y, sobre todo, el violeta.
    vec3 seen = mix(sharp, wide, fringe * vec3(0.5, 0.0, 0.9));
    float clear = dot(seen, vec3(0.3, 0.59, 0.11));
    seen = mix(vec3(clear), seen, tint) * gain + vec3(0.9, 0.85, 0.75) * glow;
    gl_FragColor = vec4(seen, 1.0);
    #include <colorspace_fragment>
  }
`;
