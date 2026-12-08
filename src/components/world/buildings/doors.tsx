import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import type { Mesh } from 'three';
import { BRAND, Block, mix } from '../kit';

/** Where a building's front door is, in its own units: the middle of the opening, its floor, its height and width, and the glass line. */
export interface Doorway {
  x: number;
  bottom: number;
  z: number;
  width: number;
  height: number;
}

/** The warm light of the gown room, which shows through the open doors and fills the screen as you step in. */
export const ROOM_LIGHT = mix(BRAND.beige, BRAND.white, 0.55);

const LEAF_DEPTH = 0.03;

interface Props {
  doorway: Doorway;
  glass: string;
  handle: string;
  /** From 0, shut, to 1, wide open. Read every frame, so a scene can open the doors without re-rendering. */
  open?: RefObject<number>;
}

/** A pair of glass doors that slide apart, with the room's light behind them. The fixed glass either side is the building's own. */
export function SlidingDoors({ doorway: { x, bottom, z, width, height }, glass, handle, open }: Props) {
  const leaves = useRef<(Mesh | null)[]>([]);
  const light = useRef<Mesh>(null);

  useFrame(() => {
    const share = open?.current ?? 0;
    leaves.current.forEach((leaf, i) => {
      if (leaf) leaf.position.x = x + (i ? 1 : -1) * (width / 4 + share * width * 0.48);
    });
    if (light.current) light.current.visible = share > 0;
  });

  return (
    <group>
      {[-1, 1].map((side, i) => (
        <Block
          key={side}
          ref={(leaf) => void (leaves.current[i] = leaf)}
          size={[width / 2, height, LEAF_DEPTH]}
          radius={0}
          color={glass}
          position={[x + (side * width) / 4, bottom + height / 2, z + LEAF_DEPTH]}
        >
          <Block size={[0.035, height * 0.35, 0.05]} radius={0.01} color={handle} position={[(-side * width) / 4 + side * 0.06, 0, 0.02]} />
        </Block>
      ))}
      <mesh ref={light} position={[x, bottom + height / 2, z - 0.02]} visible={false}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color={ROOM_LIGHT} toneMapped={false} />
      </mesh>
    </group>
  );
}
