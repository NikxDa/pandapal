#version 300 es
precision highp float;

uniform sampler2D noiseGrid;
uniform float angle;
uniform float offset;
in vec2 coords;
out vec4 fragment;

float noiseAt(vec2 point) {
  vec2 position = floor(point) + smoothstep(0.0, 1.0, fract(point));
  return texture(noiseGrid, (position + 0.5) / 256.0).r * 2.0 - 1.0;
}

float cloud(vec2 point, int layers, float decay) {
  float amplitude = 1.0;
  float total = 0.0;
  for (int layer = 0; layer < layers; ++layer) {
    total += amplitude * noiseAt(point);
    point = mat2(1.61, -1.24, 1.24, 1.61) * point + vec2(50.0, 80.0);
    amplitude *= decay;
  }
  return total;
}

void main() {
  float cosine = cos(angle);
  float sine = sin(angle);
  vec2 point = mat2(cosine, -sine, sine, cosine) * coords + offset;
  float warpX = cloud(point * vec2(1.7, 1.75), 5, 0.45);
  float warpY = cloud(point * vec2(1.6, 1.9) + vec2(20.0, 5.0), 6, 0.45);
  vec2 warped = point + vec2(0.15 * warpX, 0.16 * warpY);
  float base = cloud(warped * vec2(2.15, 2.2), 4, 0.37);
  float bend = cloud(warped * vec2(2.8, 3.1) + vec2(10.0, 0.0), 5, 0.45);
  float flow = warped.y + 0.074 * bend + 0.022 * cloud(warped * vec2(5.0, 6.0), 6, 0.48);
  vec2 strand = vec2(warped.x, flow);
  float plume = noiseAt(strand * vec2(2.4, 8.0))
              + 0.53 * noiseAt(strand * vec2(4.0, 16.0))
              + 0.27 * noiseAt(strand * vec2(6.0, 38.0));
  float flecks = 0.13 * noiseAt(strand * vec2(10.0, 78.0))
               + 0.07 * noiseAt(strand * vec2(22.0, 170.0))
               + 0.04 * noiseAt(strand * vec2(34.0, 350.0));
  float tone = 0.39 + 0.42 * base + 0.155 * plume + 0.08 * warpX + 0.62 * flecks;
  float pigment = 0.5 + 0.5 * tanh((tone - 0.5) * 2.25);

  // Premultiplied white over the live CSS pigment. The grain stays sharp above it.
  fragment = vec4(1.0 - pigment);
}
