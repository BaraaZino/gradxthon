import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Line,
  LineDashedMaterial,
  MathUtils,
  MeshBasicMaterial,
  QuadraticBezierCurve3,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';
import { INVITATIONS_STATION, meta, stations } from '@/lib/data';
import { bonusOf, guestLabel, isNamed, useGuests } from '@/lib/guests';
import type { JourneyMotion } from '@/lib/motion';
import type { Profile } from '@/lib/types';
import { guestModel } from '../avatar';
import { Block, BRAND, COLORS, mix, paint, Plinth, Sign, vertexPaint } from '../kit';
import { INVITATIONS_FACING } from '../layout';

/** Stop 0 is the welcome screen, so station i is stop i + 1. */
const STOP = stations.findIndex(({ id }) => id === INVITATIONS_STATION) + 1;
const station = stations[STOP - 1];

/** Where things stand on the plinth, which turns to face the station's camera. The envelope is on the right, where the journey comes from. */
const ENVELOPE = new Vector3(2.5, 0.3, -0.4);
const ENVELOPE_SCALE = 0.5;
const GUEST_GAP = 1.6;
const guestX = (i: number) => 0.3 - i * GUEST_GAP;
const GUEST_Z = 0.5;

/** Seconds a card takes to fly to its guest, and the wait between one card and the next. */
const FLIGHT = 1.1;
const STAGGER = 0.35;

const CARD = { width: 2.3, height: 3.3 };
/** The locked extra card floats above the envelope's right corner, clear of its flap. */
const LOCKED_Y = 4.3;
const IN_HAND = 0.26;

/**
 * Guests are dressed as for the ceremony once the graduate says whether each is a man or a woman. Until then a plain figure
 * in the palette stands in, one colour each so they read apart, and an unnamed guest is only its faint outline.
 */
const GUEST_HEIGHT = 1.63;
const GUEST_COLORS = [BRAND.blue, BRAND.sand, BRAND.beige];
const body = new CylinderGeometry(0.24, 0.42, 1.15, 16).translate(0, 0.575, 0);
const head = new SphereGeometry(0.23, 20, 14).translate(0, GUEST_HEIGHT - 0.23, 0);
const ghost = new MeshBasicMaterial({ color: BRAND.beige, transparent: true, opacity: 0.35, depthWrite: false });
const pathLit = new LineDashedMaterial({ color: BRAND.white, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.9 });
const pathDim = new LineDashedMaterial({ color: BRAND.white, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.35 });
const lockedCard = new MeshBasicMaterial({ color: BRAND.beige, transparent: true, opacity: 0.2, depthWrite: false });

function triangle(width: number, height: number) {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
}
const flap = triangle(6.8, 2.6);
const pocket = triangle(6.8, 2.5);

/** A card's place in the envelope, fanned out with the others, and in its guest's hand. */
function slotOf(i: number, count: number) {
  const spread = i - (count - 1) / 2;
  return {
    position: new Vector3(ENVELOPE.x + spread * 0.62, ENVELOPE.y + 3.9 * ENVELOPE_SCALE, ENVELOPE.z - 0.1 + i * 0.04),
    tilt: -spread * 0.11,
  };
}
/** A card in its guest's left hand, held out beside them so it doesn't hide them. */
const handOf = (i: number) => new Vector3(guestX(i) + 0.58, 1.27, GUEST_Z + 0.3);

function flightOf(i: number, count: number) {
  const from = slotOf(i, count).position;
  const to = handOf(i);
  const top = new Vector3((from.x + to.x) / 2, Math.max(from.y, to.y) + 2.1, (from.z + to.z) / 2 + 0.3);
  return new QuadraticBezierCurve3(from, top, to);
}

/** The extra invitation the rehearsal earns: a faint card with a lock, above the envelope. */
function LockedInvitation({ label }: { label: string }) {
  const outline = useMemo(() => {
    const [w, h] = [0.8, 1.1];
    const geometry = new BufferGeometry().setFromPoints(
      [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].map(([x, y]) => new Vector3(x / 2, y / 2, 0)),
    );
    const line = new Line(geometry, pathLit);
    line.computeLineDistances();
    return line;
  }, []);
  useEffect(() => () => outline.geometry.dispose(), [outline]);
  return (
    <group>
      <mesh material={lockedCard}>
        <planeGeometry args={[0.8, 1.1]} />
      </mesh>
      <primitive object={outline} />
      <group position={[0, -0.02, 0.03]}>
        <Block size={[0.34, 0.26, 0.08]} radius={0.04} color={COLORS.cream} />
        <mesh position-y={0.15} material={paint(COLORS.cream)}>
          <torusGeometry args={[0.11, 0.035, 8, 16, Math.PI]} />
        </mesh>
      </group>
      <Sign width={2.4} height={0.36} lines={[{ text: label, size: 0.52, color: COLORS.deep }]} background={COLORS.cream} position={[0, -0.85, 0]} />
    </group>
  );
}

interface Props {
  profile: Profile | null;
  motion: JourneyMotion;
  reducedMotion: boolean;
}

/**
 * Station 4: an envelope, and one invitation for each guest the graduate may bring. As each guest is named, their card flies
 * out of the envelope to them, so the scene says "one invitation, one person" before the card is read. The rehearsal's extra
 * invitation waits above, locked.
 */
export function Invitations({ profile, motion, reducedMotion }: Props) {
  const { guests } = useGuests(profile?.graduate ?? null);
  const count = guests.length;
  const named = guests.map(isNamed);
  const namedKey = named.join();
  const bonus = station ? bonusOf(station) : null;
  const cards = useRef<(Group | null)[]>([]);
  const lockedRef = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const flight = useRef({ here: false, progress: [] as number[], startAt: [] as number[] });

  const flights = useMemo(() => Array.from({ length: count }, (_, i) => flightOf(i, count)), [count]);
  const paths = useMemo(
    () =>
      flights.map((curve) => {
        const line = new Line(new BufferGeometry().setFromPoints(curve.getPoints(40)), pathDim);
        line.computeLineDistances();
        return line;
      }),
    [flights],
  );
  useEffect(() => () => paths.forEach((line) => line.geometry.dispose()), [paths]);

  // A named guest's path is drawn brighter. Without animation nothing moves on its own, so the change asks for a frame.
  useEffect(() => {
    const lit = namedKey.split(',');
    paths.forEach((line, i) => (line.material = lit[i] === 'true' ? pathLit : pathDim));
    invalidate();
  }, [namedKey, paths, invalidate]);

  useFrame(({ clock }, delta) => {
    const state = flight.current;
    const time = clock.elapsedTime;
    const here = Math.abs(motion.current - STOP) < 0.3;
    // Arriving at the station sends the named guests' cards out of the envelope again, one after another.
    if (here && !state.here) {
      let order = 0;
      state.progress = named.map(() => 0);
      state.startAt = named.map((isGuest) => (isGuest ? time + 0.3 + STAGGER * order++ : time));
    }
    state.here = here;
    if (Math.abs(motion.current - STOP) > 1.5 && !reducedMotion) return;

    cards.current.forEach((card, i) => {
      if (!card) return;
      const target = named[i] ? 1 : 0;
      let progress = state.progress[i] ?? target;
      if (reducedMotion) progress = target;
      else if (time >= (state.startAt[i] ?? 0)) progress = MathUtils.clamp(progress + (Math.sign(target - progress) * Math.min(delta, 0.05)) / FLIGHT, 0, 1);
      state.progress[i] = progress;

      const eased = MathUtils.smootherstep(progress, 0, 1);
      flights[i]?.getPoint(eased, card.position);
      const { tilt } = slotOf(i, count);
      const arc = Math.sin(Math.PI * eased);
      card.rotation.set(0, eased * Math.PI * 2, MathUtils.lerp(tilt, 0.25, eased) + arc * 0.4);
      card.scale.setScalar(MathUtils.lerp(ENVELOPE_SCALE, IN_HAND, eased));
      if (!reducedMotion && progress === 1) card.position.y += Math.sin(time * 1.6 + i) * 0.03;
    });
    if (lockedRef.current && !reducedMotion) lockedRef.current.position.y = LOCKED_Y + Math.sin(time * 1.1) * 0.08;
  });

  return (
    <group rotation-y={MathUtils.degToRad(INVITATIONS_FACING)}>
      <Plinth radius={8} />

      <group position={ENVELOPE} rotation-x={-0.1} scale={ENVELOPE_SCALE}>
        <Block size={[7, 4.4, 0.25]} color={mix(BRAND.turquoise, BRAND.black, 0.2)} position={[0, 2.2, -0.5]} />
        <mesh geometry={flap} material={paint(BRAND.turquoise)} position={[0, 4.3, -0.65]} castShadow />
        <Block size={[7, 2.5, 0.2]} color={COLORS.white} position={[0, 1.25, 0.45]} />
        <mesh geometry={pocket} material={paint(COLORS.white)} position={[0, 0.2, 0.55]} castShadow />
        <mesh position={[0, 2.35, 0.75]} rotation-x={Math.PI / 2} material={paint(COLORS.gold)} castShadow>
          <cylinderGeometry args={[0.55, 0.55, 0.2, 32]} />
        </mesh>
      </group>

      {paths.map((line, i) => (
        <primitive key={i} object={line} />
      ))}

      {guests.map((guest, i) => (
        <group
          key={i}
          ref={(card) => {
            cards.current[i] = card;
          }}
          position={slotOf(i, count).position}
          scale={ENVELOPE_SCALE}
        >
          <Block size={[CARD.width, CARD.height, 0.05]} radius={0.02} color={COLORS.gold} />
          <Sign
            width={CARD.width - 0.2}
            height={CARD.height - 0.2}
            lines={[
              { text: 'دعوة', size: 0.2, color: COLORS.deep },
              { text: `حفل الدفعة ${meta.batch}`, size: 0.1 },
            ]}
            position={[0, 0, 0.035]}
          />
        </group>
      ))}

      {guests.map((guest, i) => {
        const isGuest = isNamed(guest);
        const color = GUEST_COLORS[i % GUEST_COLORS.length];
        return (
          <group key={i} position={[guestX(i), 0.3, GUEST_Z]}>
            {isGuest && guest.gender ? (
              <mesh geometry={guestModel(guest.gender, GUEST_HEIGHT)} material={vertexPaint} castShadow />
            ) : isGuest ? (
              <>
                <mesh geometry={body} material={paint(color)} castShadow />
                <mesh geometry={head} material={paint(COLORS.skin)} castShadow />
              </>
            ) : (
              <>
                <mesh geometry={body} material={ghost} />
                <mesh geometry={head} material={ghost} />
              </>
            )}
            <Sign
              width={1.4}
              height={0.36}
              lines={[{ text: guestLabel(guest, i), size: 0.58, color: isGuest ? COLORS.deep : COLORS.lilac }]}
              background={isGuest ? COLORS.white : COLORS.cream}
              position={[0, 0.25, 0.78]}
              rotation-x={-0.25}
            />
          </group>
        );
      })}

      {bonus && (
        <group ref={lockedRef} position={[ENVELOPE.x + 1.3, LOCKED_Y, ENVELOPE.z + 0.2]}>
          <LockedInvitation label={`${bonus.count === 1 ? 'دعوة إضافية' : `${bonus.count} دعوات إضافية`} بعد ${bonus.title}`} />
        </group>
      )}
    </group>
  );
}
