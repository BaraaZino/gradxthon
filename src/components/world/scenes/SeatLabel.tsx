import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { MathUtils, Vector3, type Group, type Mesh } from 'three';
import { collegeByCode, shortCollegeName } from '@/lib/data';
import { freeArea, isWide } from '@/lib/freeArea';
import { zoneOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { FIELD_OF_VIEW } from '../camera';
import { COLORS, Sign } from '../kit';
import { STADIUM_SCALE } from '../layout';
import { boardOf, boardsGeometry } from './BlockNames';

/** The label's size and lowest place above the seat, in pixels. */
const PHONE = { height: 56, above: 46 };
const DESKTOP = { width: 88, height: 34, above: 40, highest: 110, furthest: 280 };
const STEP = 10;
const EDGE = 10;
/** Closer than this you are looking from the seat itself. */
const FROM_SEAT = 7;
/** Drawn this much nearer to the camera than the seat, so nothing stands in front of it. */
const NEARER = 0.35;
const HALF_VIEW = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));

const needsLine = (dx: number) => Math.abs(dx) > DESKTOP.width / 2 + EDGE;

const point = new Vector3();
const forward = new Vector3();
const corners = boardsGeometry.attributes.position;

interface Props {
  profile: Profile;
  seat: { x: number; z: number };
  /** The full height of the light over the seat. The label never stands higher. */
  lightHeight: number;
  reducedMotion: boolean;
  /** Called every frame with how much of the light to show, so it ends at the label and is out of the way when you look from the seat. */
  onReach: (share: number) => void;
}

/**
 * "مقعدك" on the light over your seat. It faces you and keeps its size on the screen, however far away the seat is.
 * On a phone, which has no room for the boards that name the blocks, it also names your college. On a wider screen it
 * takes the first place where it covers none of those names: on the light, under your own gold board, or to the right
 * with a line to your seat.
 */
export function SeatLabel({ profile, seat, lightHeight, reducedMotion, onReach }: Props) {
  const label = useRef<Group>(null);
  const line = useRef<Mesh>(null);
  const place = useRef<{ dx: number; dy: number } | null>(null);
  const wide = useThree(({ size }) => isWide(size.width));
  const college = collegeByCode(profile.collegeCode);
  const title = profile.graduate ? 'مقعدك' : 'منطقتك';
  const yourBoard = boardOf(zoneOf(profile));
  const name = college ? shortCollegeName(college.name) : '';
  const height = wide ? DESKTOP.height : PHONE.height;
  const width = wide ? DESKTOP.width : Math.max(116, name.length * 8.6);

  useFrame(({ camera, size }, delta) => {
    const parent = label.current?.parent;
    if (!label.current || !parent) return;
    const toScreen = (x: number, y: number, z: number) => {
      parent.localToWorld(point.set(x, y, z)).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };

    const at = toScreen(seat.x * STADIUM_SCALE, 0.2, seat.z * STADIUM_SCALE);
    const lightTop = at.y - toScreen(seat.x * STADIUM_SCALE, 0.2 + lightHeight, seat.z * STADIUM_SCALE).y;
    parent.localToWorld(point.set(seat.x * STADIUM_SCALE, 0.2, seat.z * STADIUM_SCALE)).sub(camera.position);
    const depth = point.dot(camera.getWorldDirection(forward));
    const area = freeArea(size.width, size.height);
    const inArea = at.x > area.left && at.x < area.left + area.width && at.y > area.top && at.y < area.top + area.height;

    /** Keeps the label inside the free area. `up` is how far above the seat it stands. */
    const beside = (x: number, up: number) => ({
      dx: MathUtils.clamp(x, area.left + width / 2 + EDGE, area.left + area.width - width / 2 - EDGE) - at.x,
      dy: Math.max(at.y - up, area.top + height / 2 + EDGE) - at.y,
    });
    let goal: { dx: number; dy: number } | undefined = beside(at.x, PHONE.above);
    if (wide) {
      const names = Array.from({ length: corners.count / 4 }, (_, board) => {
        const ends = [0, 1, 2, 3].map((i) => toScreen(corners.getX(board * 4 + i), corners.getY(board * 4 + i), corners.getZ(board * 4 + i)));
        const [xs, ys] = [ends.map((end) => end.x), ends.map((end) => end.y)];
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
      });
      const yours = names[yourBoard];
      const options = [];
      for (let up = DESKTOP.above; up <= Math.min(lightTop, DESKTOP.highest); up += STEP) options.push(beside(at.x, up));
      options.push(beside((yours.left + yours.right) / 2, at.y - yours.bottom - height / 2 - 2));
      for (let right = 60; right <= DESKTOP.furthest; right += STEP) for (const up of [0, 14, -14, 28]) options.push(beside(at.x + right, up));
      const covers = (x: number, y: number, halfWidth: number, halfHeight: number) =>
        names.some(({ left, right, top, bottom }) => x + halfWidth > left && x - halfWidth < right && y + halfHeight > top && y - halfHeight < bottom);
      goal = options.find(
        ({ dx, dy }) =>
          !covers(at.x + dx, at.y + dy, width / 2, height / 2) &&
          (!needsLine(dx) || [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].every((share) => !covers(at.x + dx * share, at.y + dy * share, 2, 2))),
      );
    }

    label.current.visible = depth > FROM_SEAT && inArea && goal !== undefined;
    if (!label.current.visible || !goal) place.current = null;
    else if (!place.current || reducedMotion) place.current = goal;
    else {
      place.current.dx = MathUtils.damp(place.current.dx, goal.dx, 8, delta);
      place.current.dy = MathUtils.damp(place.current.dy, goal.dy, 8, delta);
    }
    onReach(depth > FROM_SEAT ? MathUtils.clamp(-(place.current?.dy ?? 0), DESKTOP.above, lightTop) / lightTop : 0.001);
    if (!place.current) return;

    point.set(((at.x + place.current.dx) / size.width) * 2 - 1, 1 - ((at.y + place.current.dy) / size.height) * 2, 0.5).unproject(camera).sub(camera.position);
    point.multiplyScalar((depth * NEARER) / point.dot(forward)).add(camera.position);
    if (line.current) {
      const { dx, dy } = place.current;
      line.current.visible = wide && needsLine(dx);
      line.current.position.set(-dx / 2, dy / 2, -0.5);
      line.current.rotation.z = Math.atan2(-dy, dx);
      line.current.scale.set(Math.hypot(dx, dy), 3, 1);
    }
    label.current.position.copy(parent.worldToLocal(point));
    label.current.quaternion.copy(camera.quaternion);
    label.current.scale.setScalar((2 * HALF_VIEW * depth * NEARER) / size.height);
  });

  return (
    <group ref={label} name="seat-label" visible={false}>
      <Sign
        width={width}
        height={height}
        lines={[{ text: title, size: wide ? 0.62 : 0.32, color: COLORS.night }, ...(wide ? [] : [{ text: name, size: 0.36, color: COLORS.night }])]}
        background={COLORS.gold}
      />
      <mesh ref={line}>
        <planeGeometry />
        <meshBasicMaterial color={COLORS.gold} toneMapped={false} />
      </mesh>
    </group>
  );
}
