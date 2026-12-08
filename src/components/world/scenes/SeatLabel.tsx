import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { MathUtils, Vector3, type Group } from 'three';
import { collegeByCode, shortCollegeName } from '@/lib/data';
import { freeArea, isWide } from '@/lib/freeArea';
import type { Profile } from '@/lib/types';
import { FIELD_OF_VIEW } from '../camera';
import { COLORS, Sign } from '../kit';
import { STADIUM_SCALE } from '../layout';

/** The label's lowest clearance above the graduate's head, in pixels. */
const ABOVE = 34;
const FIGURE_HEAD_Y = 1.65;
const EDGE = 10;
/** Closer than this you are looking from the seat itself. */
const FROM_SEAT = 7;
/** Drawn this much nearer to the camera than the seat, so nothing stands in front of it. */
const NEARER = 0.35;
const HALF_VIEW = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));

const point = new Vector3();
const forward = new Vector3();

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
 * "مقعدك" and your college's name on the light over your seat. It faces you and keeps its size on screen
 * on every device, so only your own college is named until you tap or hover over another block.
 */
export function SeatLabel({ profile, seat, lightHeight, reducedMotion, onReach }: Props) {
  const label = useRef<Group>(null);
  const place = useRef<{ dx: number; dy: number } | null>(null);
  const wide = useThree(({ size }) => isWide(size.width));
  const college = collegeByCode(profile.collegeCode);
  const title = profile.graduate ? 'مقعدك' : 'منطقتك';
  const name = college ? shortCollegeName(college.name) : '';
  const height = wide ? 54 : 56;
  const width = Math.max(wide ? 128 : 118, name.length * (wide ? 9.2 : 8.6));

  useFrame(({ camera, size }, delta) => {
    const parent = label.current?.parent;
    if (!label.current || !parent) return;
    const toScreen = (x: number, y: number, z: number) => {
      parent.localToWorld(point.set(x, y, z)).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };

    const at = toScreen(seat.x * STADIUM_SCALE, FIGURE_HEAD_Y, seat.z * STADIUM_SCALE);
    const lightTop = at.y - toScreen(seat.x * STADIUM_SCALE, 0.2 + lightHeight, seat.z * STADIUM_SCALE).y;
    parent.localToWorld(point.set(seat.x * STADIUM_SCALE, FIGURE_HEAD_Y, seat.z * STADIUM_SCALE)).sub(camera.position);
    const depth = point.dot(camera.getWorldDirection(forward));
    const area = freeArea(size.width, size.height);
    const inArea = at.x > area.left && at.x < area.left + area.width && at.y > area.top && at.y < area.top + area.height;

    const goal = {
      dx: MathUtils.clamp(at.x, area.left + width / 2 + EDGE, area.left + area.width - width / 2 - EDGE) - at.x,
      dy: Math.max(at.y - ABOVE - height / 2, area.top + height / 2 + EDGE) - at.y,
    };

    label.current.visible = depth > FROM_SEAT && inArea;
    if (!label.current.visible) place.current = null;
    else if (!place.current || reducedMotion) place.current = goal;
    else {
      place.current.dx = MathUtils.damp(place.current.dx, goal.dx, 8, delta);
      place.current.dy = MathUtils.damp(place.current.dy, goal.dy, 8, delta);
    }
    onReach(depth > FROM_SEAT ? MathUtils.clamp(-(place.current?.dy ?? 0), ABOVE, lightTop) / lightTop : 0.001);
    if (!place.current) return;

    point.set(((at.x + place.current.dx) / size.width) * 2 - 1, 1 - ((at.y + place.current.dy) / size.height) * 2, 0.5).unproject(camera).sub(camera.position);
    point.multiplyScalar((depth * NEARER) / point.dot(forward)).add(camera.position);
    label.current.position.copy(parent.worldToLocal(point));
    label.current.quaternion.copy(camera.quaternion);
    label.current.scale.setScalar((2 * HALF_VIEW * depth * NEARER) / size.height);
  });

  return (
    <group ref={label} name="seat-label" visible={false}>
      <Sign
        width={width}
        height={height}
        lines={[
          { text: title, size: 0.32, color: COLORS.night },
          ...(name ? [{ text: name, size: 0.38, color: COLORS.night }] : []),
        ]}
        background={COLORS.gold}
      />
    </group>
  );
}
