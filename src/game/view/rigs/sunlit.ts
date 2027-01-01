import { Color, ShaderMaterial, Vector2, Vector3 } from 'three';

/** Una bola a la que solo alumbra el Sol de la maqueta: medio lado de día y medio de noche. */
export class Sunlit extends ShaderMaterial {
  constructor(color: string) {
    super({
      uniforms: { tint: { value: new Color(color) }, toSun: { value: new Vector3(1, 0, 0) } },
      vertexShader: /* glsl */ `
        varying vec3 out_;
        void main() {
          out_ = normalize( mat3( modelMatrix ) * normal );
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint;
        uniform vec3 toSun;
        varying vec3 out_;
        void main() {
          float day = smoothstep( -0.06, 0.12, dot( normalize( out_ ), toSun ) );
          gl_FragColor = vec4( tint * ( 0.05 + day ), 1.0 );
          #include <colorspace_fragment>
        }`,
    });
  }
  face(x: number, y: number, z: number): void {
    (this.uniforms.toSun!.value as Vector3).set(x, y, z).normalize();
  }
}

/** La Luna tal como se ve desde la Tierra: su fase, y lo que le pasa en un eclipse. */
export class MoonFace extends ShaderMaterial {
  constructor() {
    super({
      uniforms: { toSun: { value: new Vector3() }, eclipse: { value: new Vector2() } },
      vertexShader: /* glsl */ `
        varying vec2 at;
        void main() {
          at = ( uv * 2.0 - 1.0 ) * 1.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      // eclipse.x: de Sol; eclipse.y: de Luna.
      fragmentShader: /* glsl */ `
        uniform vec3 toSun;
        uniform vec2 eclipse;
        varying vec2 at;
        float spot( vec2 where, float size ) {
          return 1.0 - smoothstep( size * 0.6, size, distance( at, where ) );
        }
        void main() {
          float away = length( at );
          vec3 sky = vec3( 0.008, 0.012, 0.03 );
          float crown = eclipse.x * pow( max( 0.0, 1.5 - away ), 2.0 ) * 2.2;
          vec3 color = sky + crown * vec3( 1.0, 0.93, 0.82 );
          if ( away < 1.0 ) {
            vec3 n = vec3( at, sqrt( 1.0 - away * away ) );
            float day = smoothstep( -0.02, 0.06, dot( n, toSun ) );
            float seas = 0.34 * spot( vec2( -0.35, 0.42 ), 0.42 ) + 0.3 * spot( vec2( 0.3, 0.3 ), 0.34 )
              + 0.28 * spot( vec2( 0.52, 0.02 ), 0.3 ) + 0.26 * spot( vec2( -0.55, 0.0 ), 0.44 )
              + 0.2 * spot( vec2( -0.2, -0.32 ), 0.26 );
            vec3 ground = vec3( 0.83, 0.82, 0.78 ) * ( 1.0 - min( seas, 0.5 ) );
            ground += 0.16 * spot( vec2( -0.08, -0.72 ), 0.09 );
            color = ground * mix( 0.015 + day, 0.0, eclipse.x );
            color = mix( color, ground * vec3( 0.5, 0.13, 0.05 ), eclipse.y );
          }
          gl_FragColor = vec4( color, 1.0 );
          #include <colorspace_fragment>
        }`,
    });
  }
  show(phase: number, eclipse: 'sun' | 'moon' | null): void {
    const angle = (phase * Math.PI) / 180;
    (this.uniforms.toSun!.value as Vector3).set(Math.sin(angle), 0, -Math.cos(angle));
    (this.uniforms.eclipse!.value as Vector2).set(
      eclipse === 'sun' ? 1 : 0,
      eclipse === 'moon' ? 1 : 0,
    );
  }
}
