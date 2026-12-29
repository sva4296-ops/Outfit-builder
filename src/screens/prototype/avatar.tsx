import { Group, LinearGradient, Oval, Path, vec } from '@shopify/react-native-skia';

// The avatar lives in its own coordinate space; the canvas scales it to the screen.
export const AVATAR_WIDTH = 400;
export const AVATAR_HEIGHT = 900;

const CENTER = AVATAR_WIDTH / 2;
const SKIN = ['#E3B893', '#CF9F78'];

/** Builds one body half; coordinates are offsets from the vertical center line. */
function half(side: 1 | -1, commands: (string | number[])[]) {
  return commands
    .map((c) =>
      typeof c === 'string' ? c : c.map((n, i) => (i % 2 === 0 ? CENTER + side * n : n)).join(' '),
    )
    .join(' ');
}

const ARM = [
  'M', [62, 184],
  'C', [84, 186, 97, 200, 99, 228],
  'C', [102, 272, 110, 306, 115, 344],
  'C', [121, 384, 127, 420, 130, 452],
  'C', [137, 470, 139, 496, 132, 514],
  'C', [127, 526, 116, 522, 114, 508],
  'C', [111, 490, 111, 470, 112, 454],
  'C', [104, 420, 94, 386, 89, 348],
  'C', [83, 312, 74, 280, 66, 248],
  'Z',
];

// Starts 2 units past the center line so the two halves overlap without a seam.
const TORSO_AND_LEG = [
  'M', [-2, 120],
  'L', [21, 120],
  'C', [21, 146, 22, 158, 34, 166],
  'C', [50, 175, 72, 177, 84, 194],
  'C', [86, 216, 76, 236, 73, 258],
  'C', [70, 292, 57, 316, 57, 344],
  'C', [57, 376, 74, 400, 76, 440],
  'C', [79, 510, 65, 576, 56, 628],
  'C', [51, 658, 57, 690, 52, 724],
  'C', [47, 764, 37, 796, 35, 830],
  'C', [38, 850, 50, 866, 46, 874],
  'C', [40, 881, 20, 881, 15, 873],
  'C', [12, 860, 17, 846, 15, 828],
  'C', [12, 790, 8, 752, 11, 716],
  'C', [13, 690, 11, 660, 11, 630],
  'C', [10, 580, 6, 530, 4, 476],
  'L', [-2, 472],
  'Z',
];

export function Avatar() {
  return (
    <Group>
      <LinearGradient start={vec(CENTER, 0)} end={vec(CENTER, AVATAR_HEIGHT)} colors={SKIN} />
      <Path path={half(1, ARM)} />
      <Path path={half(-1, ARM)} />
      <Path path={half(1, TORSO_AND_LEG)} />
      <Path path={half(-1, TORSO_AND_LEG)} />
      <Oval x={CENTER - 41} y={24} width={82} height={112} />
    </Group>
  );
}
