import {
  Canvas,
  FilterMode,
  Group,
  Image as SkiaImage,
  ImageShader,
  ImageSVG,
  MipmapMode,
  Paint,
  Shadow,
  type SkImage,
  Skia,
  type Transforms3d,
  Vertices,
} from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type LayoutRectangle, type StyleProp, useColorScheme, View, type ViewStyle } from 'react-native';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import { Skeleton } from '@/components/skeleton';
import { shownImage } from '@/data/garment-shapes';
import { drawBody, SKIN_TONES } from '@/data/sample-garments';
import { type BodyMetrics, CENTER, fitSvgToBody, fitToBody, getBodyMetrics, type Profile } from '@/lib/body';
import { moveByCut } from '@/lib/cut';
import { drape, type Mesh } from '@/lib/drape';
import { imageInfo, readPixels } from '@/lib/image-pixels';
import { type Garment, type Outfit, outfitLabel, type Photo, placeOnBody } from '@/lib/outfit';
import { photoUri } from '@/lib/photo-files';
import { useLogo } from '@/lib/photo-logo';
import { useWardrobe } from '@/lib/wardrobe';

// Black clothes would vanish on the dark background without a faint light edge.
const DARK_MODE_RIM = (
  <Paint>
    <Shadow dx={0} dy={0} blur={0.8} color="rgba(244,243,238,0.7)" />
  </Paint>
);
// shortcut: iOS only, Android has no shadow that follows a transparent image.
const DARK_MODE_PHOTO_RIM: ViewStyle = {
  shadowColor: '#F4F3EE',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.7,
  shadowRadius: 0.8,
};

// The part of the 560 high drawing space that the avatar fills.
const BODY_HEIGHT = 560;
/** As wide as the drawn mannequin, or wider when the body needs it. */
const frame = ({ reach }: BodyMetrics) => {
  const half = Math.max(96, reach + 2);
  return { x: CENTER - half, width: half * 2 };
};

/** The canvas fills its view so a zoomed drawing has room, `place` says where the drawing sits before that. */
export type ArtworkZoom = {
  transform: SharedValue<Transforms3d>;
  place: (canvas: LayoutRectangle) => LayoutRectangle;
};

type ArtworkProps = {
  label: string;
  style: StyleProp<ViewStyle>;
  zoom?: ArtworkZoom;
  children: (layout: LayoutRectangle) => ReactNode;
};

/** A canvas that knows its size and reads as one image to screen readers. */
function Artwork({ label, style, zoom, children }: ArtworkProps) {
  const [layout, setLayout] = useState<LayoutRectangle>();
  const isDark = useColorScheme() === 'dark';
  const box = layout && zoom ? zoom.place(layout) : layout;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      pointerEvents="none"
      style={style}
      onLayout={(event) => setLayout(event.nativeEvent.layout)}>
      {box && (
        <Canvas style={{ flex: 1 }}>
          <Group transform={zoom?.transform} layer={isDark ? DARK_MODE_RIM : undefined}>
            <Group transform={zoom && [{ translateX: box.x }, { translateY: box.y }]}>{children(box)}</Group>
          </Group>
        </Canvas>
      )}
    </View>
  );
}

type DrawingLayerProps = { viewBox: string; content: string; layout: LayoutRectangle };

/** Draws SVG content as large as the canvas allows, centered. */
function DrawingLayer({ viewBox, content, layout }: DrawingLayerProps) {
  const svg = Skia.SVG.MakeFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${content}</svg>`,
  );
  return <ImageSVG svg={svg} width={layout.width} height={layout.height} />;
}

type FittedLayerProps = { content: string; body: BodyMetrics; layout: LayoutRectangle };

/** A drawing made for the drawn mannequin, fitted to somebody's body. */
function FittedLayer({ content, body, layout }: FittedLayerProps) {
  const { x, width } = frame(body);
  return <DrawingLayer viewBox={`${x} 0 ${width} ${BODY_HEIGHT}`} content={fitSvgToBody(content, body)} layout={layout} />;
}

type Draped = {
  image: SkImage;
  meshes: { vertices: Mesh['points']; textures: Mesh['points']; indices: number[] }[] | null;
};

// The largest avatar is about this many pixels tall per garment, the saved photo has four times as many.
const AVATAR_PHOTO_SIZE = 512;

async function loadDraped(path: string, category: Garment['category']): Promise<Draped | null> {
  const full = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(photoUri(path)));
  const pixels = full && readPixels(full, AVATAR_PHOTO_SIZE);
  const image = pixels && Skia.Image.MakeImage(imageInfo(pixels), Skia.Data.fromBytes(pixels.data), pixels.width * 4);
  if (!image) return null;

  const outline = readPixels(image, 160);
  const isInside = outline?.data.filter((_, index) => index % 4 === 3).map((alpha) => (alpha > 127 ? 1 : 0));
  const meshes = outline && isInside ? drape({ ...outline, isInside }, category) : null;
  return {
    image,
    meshes:
      meshes?.map(({ points, texture, indices }) => ({
        vertices: points,
        textures: texture.map(({ x, y }) => ({ x: x * image.width(), y: y * image.height() })),
        indices,
      })) ?? null,
  };
}

// A saved photo never changes, so every avatar in the app shares one small copy of it.
// shortcut: never emptied, about 1 MB a garment, drop the oldest once wardrobes reach hundreds of photos.
const drapedPhotos = new Map<string, Promise<Draped | null>>();

function useDraped(path: string, category: Garment['category']) {
  const [draped, setDraped] = useState<Draped | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const key = `${category}/${path}`;
    const loading = drapedPhotos.get(key) ?? loadDraped(path, category).catch(() => null);
    drapedPhotos.set(key, loading);
    loading.then((next) => isCurrent && setDraped(next));
    return () => {
      isCurrent = false;
    };
  }, [path, category]);

  return draped;
}

/** Places the 240 x 560 drawing space, seen through `view`, in the middle of the canvas like an SVG. */
function fitView(view: { x: number; y: number; width: number; height: number }, layout: LayoutRectangle) {
  const scale = Math.min(layout.width / view.width, layout.height / view.height);
  return [
    { translateX: (layout.width - view.width * scale) / 2 - view.x * scale },
    { translateY: (layout.height - view.height * scale) / 2 - view.y * scale },
    { scale },
  ] as const;
}

const bodyView = (body: BodyMetrics) => ({ ...frame(body), y: 0, height: BODY_HEIGHT });

type LogoLayerProps = {
  garment: Pick<Garment, 'category' | 'sketch' | 'image'>;
  /** Absent when the garment is shown by itself, as drawn. */
  body?: BodyMetrics;
  transform: ReturnType<typeof fitView>;
};

/** The logo from the garment's photo, at its place on the drawing. */
function LogoLayer({ garment: { category, sketch, image }, body, transform }: LogoLayerProps) {
  const logo = useLogo(sketch && !sketch.isLogoHidden ? { category, sketch, image } : {});
  if (!logo) return null;
  const { left, top, width, height } = logo.box;
  const place = (x: number) => {
    const point = moveByCut({ x, y: top + height / 2 }, category, sketch?.cut);
    return body ? fitToBody(point, body) : point;
  };
  const [start, end] = [place(left), place(left + width)];
  // Keeps its proportions, a stretched logo looks wrong.
  const size = { width: end.x - start.x, height: ((end.x - start.x) * height) / width };
  return (
    <Group transform={[...transform]}>
      <SkiaImage
        image={logo.image}
        fit="fill"
        x={start.x}
        y={start.y - size.height / 2}
        {...size}
        sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.Linear }}
      />
    </Group>
  );
}

type PhotoLayerProps = { category: Garment['category']; photo: Photo; body: BodyMetrics; layout: LayoutRectangle };

/** Bends a photo onto the body, or lays it flat when it has no outline to follow. */
function PhotoLayer({ category, photo, body, layout }: PhotoLayerProps) {
  const draped = useDraped(photo.path, category);
  if (!draped) return null;
  const { image, meshes } = draped;
  const flat = placeOnBody(category, photo);

  return (
    <Group transform={[...fitView(bodyView(body), layout)]}>
      {meshes ? (
        meshes.map((mesh, index) => (
          <Vertices key={index} mode="triangles" {...mesh} vertices={mesh.vertices.map((point) => fitToBody(point, body))}>
            <ImageShader image={image} tx="decal" ty="decal" />
          </Vertices>
        ))
      ) : (
        <SkiaImage image={image} fit="fill" {...flat} y={fitToBody(flat, body).y} />
      )}
    </Group>
  );
}

type GarmentArtworkProps = {
  garment: Pick<Garment, 'label' | 'category' | 'kind' | 'sketch' | 'image'>;
  style: StyleProp<ViewStyle>;
};

export function GarmentArtwork({ garment, style }: GarmentArtworkProps) {
  const isDark = useColorScheme() === 'dark';
  const { label, category, sketch } = garment;
  const image = shownImage(garment);
  const isLoading = useLogo(sketch && !sketch.isLogoHidden ? { category, sketch, image: garment.image } : {}) === undefined;

  if ('path' in image) {
    return (
      <View pointerEvents="none" style={[style, isDark && DARK_MODE_PHOTO_RIM]}>
        <Image
          source={photoUri(image.path)}
          contentFit="contain"
          accessible
          accessibilityLabel={label}
          style={{ flex: 1 }}
        />
      </View>
    );
  }
  if (isLoading) return <Skeleton style={style} />;
  const [x, y, width, height] = image.viewBox.split(' ').map(Number);
  return (
    <Artwork label={label} style={style}>
      {(layout) => (
        <>
          <DrawingLayer viewBox={image.viewBox} content={(image.lining ?? '') + image.svg} layout={layout} />
          <LogoLayer garment={garment} transform={fitView({ x, y, width, height }, layout)} />
        </>
      )}
    </Artwork>
  );
}

// Stands in until the user has set up the mannequin.
export const DEFAULT_PROFILE: Profile = {
  sex: 'female',
  heightCm: 170,
  weightKg: 65,
  build: 'average',
  skinTone: SKIN_TONES[1],
};

const ARRIVAL = { start: 240, between: 130, duration: 480 };

/** When the last of `count` garments is in place, in milliseconds. */
export const arrivalEnd = (count: number) =>
  ARRIVAL.start + Math.max(0, count - 1) * ARRIVAL.between + ARRIVAL.duration;

const COMES_FROM_BELOW: Garment['category'][] = ['shoes', 'bottom', 'shorts', 'skirt'];

type ArrivingProps = {
  time: SharedValue<number>;
  index: number;
  category: Garment['category'];
  layout: LayoutRectangle;
  children: ReactNode;
};

/** Brings a garment from outside the screen to its place on the mannequin. */
function Arriving({ time, index, category, layout, children }: ArrivingProps) {
  const distance = layout.height * (COMES_FROM_BELOW.includes(category) ? 1.4 : -1.4);
  const transform = useDerivedValue(() => {
    const passed = (time.get() - ARRIVAL.start - index * ARRIVAL.between) / ARRIVAL.duration;
    const left = 1 - Math.min(1, Math.max(0, passed));
    return [{ translateY: distance * left ** 3 }];
  });
  return <Group transform={transform}>{children}</Group>;
}

type DressedAvatarProps = {
  outfit: Outfit;
  /** Shows this body instead of the saved one. */
  profile?: Profile;
  style: StyleProp<ViewStyle>;
  zoom?: ArtworkZoom;
  /** Milliseconds since the clothes started to fly in. Without it they are simply worn. */
  arrival?: SharedValue<number>;
};

export function DressedAvatar({ outfit, profile, style, zoom, arrival }: DressedAvatarProps) {
  const { t } = useTranslation();
  const saved = useWardrobe().profile;
  const shown = profile ?? saved ?? DEFAULT_PROFILE;
  const body = getBodyMetrics(shown);

  return (
    <Artwork label={outfit.length > 0 ? t('common.dressedAvatar', { clothes: outfitLabel(outfit) }) : t('common.avatar')} style={style} zoom={zoom}>
      {(layout) => (
        <>
          <FittedLayer content={drawBody(shown)} body={body} layout={layout} />
          {outfit.map((garment, index) => {
            const image = shownImage(garment);
            const layer = 'path' in image ? (
              <PhotoLayer category={garment.category} photo={image} body={body} layout={layout} />
            ) : (
              <>
                <FittedLayer content={image.svg} body={body} layout={layout} />
                <LogoLayer garment={garment} body={body} transform={fitView(bodyView(body), layout)} />
              </>
            );
            return arrival ? (
              <Arriving key={garment.id} time={arrival} index={index} category={garment.category} layout={layout}>
                {layer}
              </Arriving>
            ) : (
              <Fragment key={garment.id}>{layer}</Fragment>
            );
          })}
        </>
      )}
    </Artwork>
  );
}
