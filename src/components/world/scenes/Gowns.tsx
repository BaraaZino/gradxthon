import { useRef } from 'react';
import type { Group } from 'three';
import { GOWN_ROOM_STATION, stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { fromRiyadh, toRiyadhInput } from '@/lib/time';
import type { Piece, Profile } from '@/lib/types';
import { Building54, DOORWAY as DOORWAY_54 } from '../buildings/Building54';
import { Building68, DOORWAY as DOORWAY_68 } from '../buildings/Building68';
import type { Doorway } from '../buildings/doors';
import { Block, COLORS, Plinth, Sign, Tree } from '../kit';
import { GownRoom } from './GownRoom';

const pickup = stations.find((station) => station.id === GOWN_ROOM_STATION);
const monthFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', timeZone: 'UTC' });

/** Where each pickup building stands in the scene, and how big. */
const PLACE = { 68: { z: -6.8, doorway: DOORWAY_68 }, 54: { z: -6.6, doorway: DOORWAY_54 } };
const BUILDING_SCALE = 0.9;
const GROUND = 0.3;

/** A building's doorway in the scene's units. */
const doorIn = ({ x, bottom, z, width, height }: Doorway, at: number): Doorway => ({
  x: x * BUILDING_SCALE,
  bottom: GROUND + bottom * BUILDING_SCALE,
  z: at + z * BUILDING_SCALE,
  width: width * BUILDING_SCALE,
  height: height * BUILDING_SCALE,
});

interface Props {
  profile: Profile | null;
  motion: JourneyMotion;
  reducedMotion: boolean;
  /** The gown room at station 3: whether the graduate is in it, and the piece in their locker the camera has come up to. */
  room: { inside: boolean; focus: Piece | null };
  onFocus: (piece: Piece | null) => void;
}

/** Stations 2 and 3: your pickup day on a calendar, and the building where you collect your gown, with the gown room inside. */
export function Gowns({ profile, motion, reducedMotion, room, onFocus }: Props) {
  const outdoorsRef = useRef<Group>(null);
  const doorsRef = useRef(0);
  const gender = profile?.gender ?? 'ذكر';
  const location = (gender === 'ذكر' ? pickup?.male : pickup?.female)?.location;
  const building = location?.match(/\d+/)?.[0];
  const day = profile?.graduate?.gown_pickup_date ?? (pickup ? toRiyadhInput(fromRiyadh(pickup.opens_at)).slice(0, 10) : '');
  const month = day && monthFormat.format(new Date(day));
  // Men collect from building 54 and women from building 68. A building we haven't modelled borrows 54's hall under its own number.
  const place = building === '68' ? PLACE[68] : PLACE[54];

  return (
    <group>
      <group ref={outdoorsRef}>
        <Plinth radius={11.5} position-z={-4} />
        {building === '68' ? (
          <Building68 position={[0, GROUND, place.z]} scale={BUILDING_SCALE} doorsOpen={doorsRef} />
        ) : (
          <Building54
            sign={building === '54' ? undefined : `مبنى ${building ?? ''}`}
            position={[0, GROUND, place.z]}
            scale={BUILDING_SCALE}
            doorsOpen={doorsRef}
          />
        )}

        <group position={[6.6, GROUND, 1.5]} rotation={[-0.1, -0.18, 0]}>
          <Block size={[3.7, 3.9, 0.4]} color={COLORS.white} position={[0, 2.15, 0]} />
          <Sign width={3.3} height={2.35} lines={[{ text: String(Number(day.slice(-2))), size: 0.78, color: COLORS.purple }]} position={[0, 1.6, 0.22]} />
          <Sign width={3.7} height={0.95} lines={[{ text: month, size: 0.6, color: COLORS.white }]} background={COLORS.purple} position={[0, 3.45, 0.22]} />
          {[-1, 1].map((x) => (
            <Block key={x} size={[0.22, 0.75, 0.6]} color={COLORS.gold} position={[x, 4.1, 0]} />
          ))}
        </group>

        <Tree position={[9.6, GROUND, -2.4]} scale={1.2} />
        <Tree position={[-9.6, GROUND, -2]} rotation-y={2} />
      </group>

      {profile && (
        <GownRoom
          key={`${profile.graduate?.student_id ?? ''} ${profile.gender} ${profile.collegeCode}`}
          motion={motion}
          profile={profile}
          reducedMotion={reducedMotion}
          inside={room.inside}
          focus={room.focus}
          onFocus={onFocus}
          door={doorIn(place.doorway, place.z)}
          doorsRef={doorsRef}
          outdoorsRef={outdoorsRef}
          location={location ?? ''}
        />
      )}
    </group>
  );
}
